import { readFileSync } from 'node:fs'
import { definePlugin, permissions } from '@instatic/plugin-sdk'

/**
 * Numbered pagination for Instatic loops.
 *
 * ONE permission: `frontend.assets`.
 *
 * That is the whole point of the design. Instatic already server-renders any
 * page of a loop at `?loop_<loopNodeId>_page=N` — nothing links to it, so the
 * capability is invisible to readers and crawlers alike. This plugin only has
 * to emit those links, which means no content hooks (`cms.hooks`), no server
 * entrypoint, no routes (`cms.routes`), no content access, and no outbound
 * network. See README → "Permissions".
 *
 * `entrypoints` is deliberately absent: it is not a field on
 * `DefinePluginConfig` and would be silently dropped. The build CLI derives
 * entrypoints from directory layout, and bundles every top-level `.ts` under
 * `frontend/` to `dist/frontend/<name>.js` — which is the path referenced below.
 *
 * The stylesheet is read at BUILD time and emitted inline. Instatic's build
 * only copies bundled `.ts` outputs and the marketplace icon into the plugin
 * zip, so an external `.css` would 404; inlining keeps the source a real,
 * editable stylesheet while shipping something the host can actually serve.
 */
const css = stripComments(readFileSync(new URL('./styles/pager.css', import.meta.url), 'utf8'))

/**
 * Drop `/* … *\/` blocks before inlining.
 *
 * The source stylesheet is more comment than rule, and every byte of it would
 * otherwise be served inside a `<style>` tag on every published page. Safe for
 * this file specifically: it contains no string literal that could hold a
 * comment delimiter.
 */
function stripComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\n{3,}/g, '\n\n').trim()
}

export default definePlugin({
  id: 'wyre.loop-pagination',
  name: 'Loop Pagination',
  version: '0.1.0',
  description:
    'Numbered pagination (1 2 3 … Next) for Instatic loops, linking the server-rendered ?loop_<id>_page=N URLs the CMS already produces.',
  license: 'MIT',
  keywords: ['pagination', 'loop', 'blog', 'seo', 'accessibility'],
  permissions: [permissions.frontendAssets],

  frontend: {
    assets: [
      {
        // Inline rather than an external file: see the note above. This
        // does NOT widen the published CSP — Instatic's base plan already
        // emits `style-src 'self' 'unsafe-inline'` for every page, because
        // the publisher writes authored styles as inline `style=` attributes
        // (src/core/publisher/cspPlan.ts).
        kind: 'style-inline',
        content: css,
        placement: 'head-end',
      },
      {
        // External, same-origin, shipped in the plugin zip. This is what
        // relaxes `script-src` to `'self'` — and `'self'` is the ONLY value
        // `frontend.assets` can ever produce, which is why the runtime is
        // bundled rather than loaded from a CDN.
        kind: 'script',
        src: 'frontend/pager.js',
        placement: 'body-end',
        strategy: 'defer',
        attrs: {
          // Marker used by the runtime to find this tag and read its config.
          // `document.currentScript` is null in ES modules, so a marker
          // attribute is the only injection-strategy-independent lookup.
          'data-instatic-pager': '',

          // ---- Configuration ------------------------------------------
          // Numbered pages shown either side of the current page.
          'data-window': '2',
          // Accessible name for the <nav> landmark. Set this per site.
          'data-label': 'Blog pagination',
          'data-previous-label': 'Previous',
          'data-next-label': 'Next',
          // Ceiling on page-count discovery. Also caps the highest page
          // number the pager will offer.
          'data-max-pages': '200',
          // Seconds a discovered page count is cached in sessionStorage.
          'data-cache-seconds': '300',
          // Restrict to specific loop node ids, comma separated. Empty means
          // every `pagination: 'infinite'` loop on any published page.
          'data-loops': '',
        },
      },
    ],
  },
})
