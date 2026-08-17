/**
 * Browser entry point — bundled by `instatic-plugin build` to
 * `dist/frontend/pager.js` and injected site-wide via `frontend.assets[]`.
 *
 * Site-wide injection means this file runs on EVERY published page, so the
 * no-match path must be free: one `querySelectorAll` against a narrow
 * attribute selector, then return.
 *
 * Note the script-tag lookup. `document.currentScript` is null inside an ES
 * module, which is why the host's own `loopRuntime.ts` silently never reads
 * its `data-instatic-loop-endpoint` attribute (it is injected as
 * `<script type="module">`). Querying for our own marker attribute instead
 * makes configuration work regardless of the injection strategy.
 */
import { parseConfig, DEFAULT_CONFIG, type PagerConfig } from './lib/config'
import { attachPager } from './lib/controller'
import { findManagedLoops } from './lib/dom'
import { probeHasMore } from './lib/probe'
import { buildFragmentUrl } from './lib/urls'

/** Marker attribute set on the injected tag by `instatic-plugin.config.ts`. */
const SCRIPT_SELECTOR = 'script[data-instatic-pager]'

function readConfig(): PagerConfig {
  const script = document.querySelector(SCRIPT_SELECTOR)
  if (!script) return DEFAULT_CONFIG
  return parseConfig((name) => script.getAttribute(name))
}

function init(): void {
  const config = readConfig()
  const loops = findManagedLoops(document, config.loops)
  if (loops.length === 0) return

  for (const loop of loops) {
    const loopId = loop.getAttribute('data-instatic-loop')
    if (!loopId) continue
    attachPager({
      loop,
      config,
      location: {
        pathname: location.pathname,
        search: location.search,
        hash: location.hash,
      },
      probe: (page) =>
        probeHasMore(
          buildFragmentUrl(config.endpoint, loopId, page, location.pathname),
          (input, requestInit) => fetch(input, requestInit),
        ),
      storage: safeSessionStorage(),
      now: () => Date.now(),
      document,
      warn: (message, error) => console.warn(message, error),
    })
  }
}

/** Storage access throws outright in some privacy modes — degrade, don't crash. */
function safeSessionStorage(): Storage | null {
  try {
    return window.sessionStorage
  } catch {
    return null
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init, { once: true })
} else {
  init()
}
