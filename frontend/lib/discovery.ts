/**
 * Total-page discovery.
 *
 * Instatic tells the browser whether a loop has a NEXT page but never how many
 * pages exist — neither the published markup nor the fragment endpoint carries
 * `totalItems` (see README → "Why discovery exists"). A numbered pager needs
 * the count, so we recover it from the one signal we do get.
 *
 * `hasMore(n)` is monotone: true for every page before the last, false from
 * the last page onward. Under a monotone predicate the total is simply the
 * smallest `n` with `hasMore(n) === false`, which an exponential probe
 * followed by a binary search finds in O(log total) requests instead of the
 * O(total) a naive walk would cost.
 *
 * Probes are memoised, and the caller seeds the memo with everything already
 * known for free — page 1's `data-instatic-loop-has-more` attribute and the
 * response for whichever page is being displayed. On a small blog that makes
 * discovery cost ZERO or ONE extra request.
 *
 * Pure: the network lives behind the injected `probe` function.
 */

export interface DiscoveryOptions {
  /** Asks the server whether pages exist beyond `page`. */
  readonly probe: (page: number) => Promise<boolean>
  /** Pre-known `hasMore` answers, so free signals are never re-fetched. */
  readonly seed?: ReadonlyMap<number, boolean>
  /**
   * Hard ceiling on the page number we will probe. Bounds both the request
   * count and the damage a mis-seeded monotone assumption could do; a listing
   * genuinely longer than this reports exactly `maxPages`.
   */
  readonly maxPages: number
}

export interface DiscoveryResult {
  readonly totalPages: number
  /** True when `maxPages` cut the search short — the real total may be higher. */
  readonly truncated: boolean
  /** Number of probe calls actually issued (seeded answers are free). */
  readonly probes: number
}

export async function discoverTotalPages(options: DiscoveryOptions): Promise<DiscoveryResult> {
  const maxPages = Math.max(1, Math.floor(options.maxPages))
  const memo = new Map<number, boolean>(options.seed ?? [])
  let probes = 0

  const hasMore = async (page: number): Promise<boolean> => {
    const cached = memo.get(page)
    if (cached !== undefined) return cached
    probes += 1
    const answer = await options.probe(page)
    memo.set(page, answer)
    return answer
  }

  // Page 1 is the last page — nothing to paginate.
  if (!(await hasMore(1))) return { totalPages: 1, truncated: false, probes }

  // Exponential probe: double until the predicate flips or we hit the ceiling.
  // `low` always holds a page known to have more after it.
  let low = 1
  let high = Math.min(2, maxPages)
  while (high < maxPages && (await hasMore(high))) {
    low = high
    high = Math.min(high * 2, maxPages)
  }

  // Ceiling reached with more still to come: report the cap honestly.
  if (await hasMore(high)) return { totalPages: maxPages, truncated: true, probes }

  // Binary search the flip point in (low, high].
  while (low + 1 < high) {
    const mid = Math.floor((low + high) / 2)
    if (await hasMore(mid)) low = mid
    else high = mid
  }

  return { totalPages: high, truncated: false, probes }
}
