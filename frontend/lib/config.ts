/**
 * Runtime configuration.
 *
 * `frontend.assets[]` is a STATIC manifest declaration — the host injects the
 * tag exactly as written and there is no runtime channel from plugin settings
 * into a published page. So configuration travels as `data-*` attributes on
 * the plugin's own `<script>` tag, declared in `instatic-plugin.config.ts` and
 * therefore visible on the install consent screen next to the permission.
 *
 * Note what is NOT configurable here: the query parameter name (it is the
 * host's `loop_<id>_page` contract) and the results-per-page (it is the loop
 * node's own `pageSize` prop, which the SERVER slices by — a client-side
 * override would be a lie about what the server returns). See README.
 *
 * Parsing takes an attribute reader rather than an element so every default
 * and coercion is covered by `tests/config.test.ts` without a DOM.
 */

export interface PagerConfig {
  /** Numbered pages shown either side of the current one. */
  readonly window: number
  /** Accessible name for the `<nav>` landmark. */
  readonly label: string
  readonly previousLabel: string
  readonly nextLabel: string
  /** Ceiling on discovery probing, and the maximum reportable page count. */
  readonly maxPages: number
  /** Base path of the loop fragment endpoint, used only for page counting. */
  readonly endpoint: string
  /** Loop ids to manage. Empty means every infinite-mode loop on the page. */
  readonly loops: readonly string[]
  /** Seconds a discovered total stays cached in `sessionStorage`. 0 disables. */
  readonly cacheSeconds: number
}

export const DEFAULT_CONFIG: PagerConfig = {
  window: 2,
  label: 'Pagination',
  previousLabel: 'Previous',
  nextLabel: 'Next',
  maxPages: 200,
  endpoint: '/_instatic/loop/',
  loops: [],
  cacheSeconds: 300,
}

/** Reads one attribute; returns null when absent. */
export type AttributeReader = (name: string) => string | null

export function parseConfig(read: AttributeReader): PagerConfig {
  return {
    window: integer(read('data-window'), DEFAULT_CONFIG.window, 0, 10),
    label: text(read('data-label'), DEFAULT_CONFIG.label),
    previousLabel: text(read('data-previous-label'), DEFAULT_CONFIG.previousLabel),
    nextLabel: text(read('data-next-label'), DEFAULT_CONFIG.nextLabel),
    maxPages: integer(read('data-max-pages'), DEFAULT_CONFIG.maxPages, 1, 10_000),
    endpoint: text(read('data-endpoint'), DEFAULT_CONFIG.endpoint),
    loops: list(read('data-loops')),
    cacheSeconds: integer(read('data-cache-seconds'), DEFAULT_CONFIG.cacheSeconds, 0, 86_400),
  }
}

function text(raw: string | null, fallback: string): string {
  const value = raw?.trim()
  return value ? value : fallback
}

/** Non-numeric and out-of-range values fall back rather than throwing. */
function integer(raw: string | null, fallback: number, min: number, max: number): number {
  if (raw === null || !/^-?\d+$/.test(raw.trim())) return fallback
  const value = Number.parseInt(raw.trim(), 10)
  if (value < min || value > max) return fallback
  return value
}

function list(raw: string | null): readonly string[] {
  if (!raw) return []
  return raw
    .split(',')
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0)
}
