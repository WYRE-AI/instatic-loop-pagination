/**
 * Short-lived cache for discovered page totals.
 *
 * Discovery costs O(log totalPages) requests. That is cheap once, and wasteful
 * on every navigation within a session, so the answer is parked in
 * `sessionStorage` for a few minutes.
 *
 * The TTL is deliberately short and NOT invalidated on publish: there is no
 * publish-version token in the published markup to key against. A stale entry
 * therefore costs at most one wrong trailing page number for `cacheSeconds`
 * after an author publishes — the links still work, and the next discovery
 * corrects it. Set `data-cache-seconds="0"` to opt out entirely.
 *
 * Every storage access is guarded: Safari in private mode and any browser with
 * storage disabled throw on access, and a pager that throws is worse than a
 * pager that re-probes.
 */

const KEY_PREFIX = 'instatic-pager:total:'

export interface StorageLike {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}

export interface CachedTotal {
  readonly totalPages: number
  /** Epoch milliseconds the entry was written. */
  readonly at: number
}

export function readCachedTotal(
  storage: StorageLike | null,
  loopId: string,
  cacheSeconds: number,
  now: number,
): number | null {
  if (!storage || cacheSeconds <= 0) return null
  let raw: string | null
  try {
    raw = storage.getItem(KEY_PREFIX + loopId)
  } catch {
    return null
  }
  if (!raw) return null

  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return null
  }
  if (typeof parsed !== 'object' || parsed === null) return null

  const entry = parsed as Partial<CachedTotal>
  if (typeof entry.totalPages !== 'number' || typeof entry.at !== 'number') return null
  if (!Number.isFinite(entry.totalPages) || entry.totalPages < 1) return null
  if (now - entry.at > cacheSeconds * 1000) return null
  return Math.floor(entry.totalPages)
}

export function writeCachedTotal(
  storage: StorageLike | null,
  loopId: string,
  totalPages: number,
  cacheSeconds: number,
  now: number,
): void {
  if (!storage || cacheSeconds <= 0) return
  const entry: CachedTotal = { totalPages, at: now }
  try {
    storage.setItem(KEY_PREFIX + loopId, JSON.stringify(entry))
  } catch {
    // Quota exceeded or storage disabled — discovery just runs again.
  }
}
