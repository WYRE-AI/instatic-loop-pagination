/**
 * URL helpers for Instatic's per-loop pagination query parameter.
 *
 * This is the heart of the plugin. Instatic ALREADY server-renders any page of
 * a loop at `?loop_<loopNodeId>_page=N` — the publisher's prefetch reads that
 * parameter, and the public router deliberately routes a request carrying it
 * past the static-artefact fast path into a full server render. The contract
 * lives in `server/publish/loopPrefetch.ts` (`loopPageQueryKey`,
 * `readPageNumber`, `canonicalRenderQuery`).
 *
 * Nothing documents it and nothing links to it, so the capability is invisible
 * to readers and to crawlers. This plugin's whole job is to emit those links.
 *
 * Consequences worth stating plainly:
 *   - Page N is REAL SERVER-RENDERED HTML, not a client-side splice. The
 *     content of `/blog?loop_x_page=2` is correct with JavaScript disabled.
 *   - Every loop on a page gets its own parameter, so two listings on one page
 *     paginate independently with no scheme of our own invention.
 *   - Junk parameters canonicalise away in the host's render cache, so
 *     preserving unrelated query state in these links costs nothing.
 */

/** Page 1 is the bare URL — never a `?…_page=1` duplicate of it. */
export const FIRST_PAGE = 1

/**
 * The host's query key for one loop's page state.
 *
 * Mirrors `loopPageQueryKey()` in `server/publish/loopPrefetch.ts`. The host
 * recognises the shape `loop_<anything>_page`.
 */
export function loopPageParam(loopId: string): string {
  return `loop_${loopId}_page`
}

/**
 * Read the requested page for one loop out of a `location.search` string.
 *
 * Mirrors the host's own leniency: anything that is not a positive integer
 * resolves to page 1, so `?loop_x_page=abc` shows the first page rather than
 * erroring.
 */
export function readPageFromSearch(search: string, loopId: string): number {
  const raw = new URLSearchParams(search).get(loopPageParam(loopId))
  if (raw === null) return FIRST_PAGE
  if (!/^\d+$/.test(raw.trim())) return FIRST_PAGE
  const page = Number.parseInt(raw.trim(), 10)
  return page >= FIRST_PAGE ? page : FIRST_PAGE
}

/**
 * Build the href for one page of one loop.
 *
 * Preserves every other query parameter — including other loops' page state,
 * which is what lets two listings on the same page paginate independently —
 * and preserves the hash.
 *
 * Page 1 DELETES the parameter instead of writing `…_page=1`. Two URLs serving
 * byte-identical content is precisely the duplicate-content signal a listing
 * page should not emit, and it keeps page 1 on the host's static fast path.
 */
export function buildPageHref(
  page: number,
  location: { pathname: string; search: string; hash?: string },
  loopId: string,
): string {
  const params = new URLSearchParams(location.search)
  const key = loopPageParam(loopId)
  if (page <= FIRST_PAGE) params.delete(key)
  else params.set(key, String(Math.floor(page)))

  const query = params.toString()
  return `${location.pathname}${query ? `?${query}` : ''}${location.hash ?? ''}`
}

/**
 * Build a loop fragment URL.
 *
 * Used ONLY for counting pages during discovery — never for rendering, since
 * navigation goes to the server-rendered page instead. `pagePath` is sent for
 * compatibility with hosts that still route the fragment endpoint on it.
 */
export function buildFragmentUrl(
  endpointBase: string,
  loopId: string,
  page: number,
  pagePath: string,
): string {
  const base = endpointBase.endsWith('/') ? endpointBase : `${endpointBase}/`
  const params = new URLSearchParams({ page: String(Math.floor(page)), pagePath })
  return `${base}${encodeURIComponent(loopId)}?${params.toString()}`
}
