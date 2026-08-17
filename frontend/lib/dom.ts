/**
 * DOM contract with the host's published loop markup.
 *
 * Every attribute this plugin reads is emitted by Instatic's own
 * `renderLoop()` for `pagination: 'infinite'` loops. They are collected here so
 * the coupling to host markup lives in exactly one file.
 *
 * `ATTR_TOTAL` is the exception: current Instatic does NOT emit it. It is read
 * opportunistically so that the moment a host ships the total (see
 * `upstream/0001-expose-loop-total-items.patch`), discovery becomes free with
 * no change to this plugin.
 */

/** Set by the host on every loop wrapper; the value is the loop's node id. */
export const ATTR_LOOP_ID = 'data-instatic-loop'
/** Only present on `pagination: 'infinite'` loops. */
export const ATTR_MODE = 'data-instatic-loop-mode'
/** `"true"` when pages exist beyond the one rendered at publish time. */
export const ATTR_HAS_MORE = 'data-instatic-loop-has-more'
/** Page number baked in at publish time — always 1 for a published listing. */
export const ATTR_PAGE = 'data-instatic-loop-page'
/** The loop's `pageSize` prop: the author-configured results-per-page. */
export const ATTR_PAGE_SIZE = 'data-instatic-loop-page-size'
/** NOT emitted by Instatic today — honoured if a host ever supplies it. */
export const ATTR_TOTAL = 'data-instatic-loop-total'

/** Marks a loop this plugin has taken over. Also drives the load-more CSS hide. */
export const ATTR_MANAGED = 'data-instatic-pager-managed'

export const LOOP_SELECTOR = `[${ATTR_LOOP_ID}][${ATTR_MODE}="infinite"]`
/** The host runtime's button, matched by either of the two hooks it sets. */
export const LOAD_MORE_SELECTOR = '[data-instatic-loop-load-more], .instatic-loop-load-more'

export interface LoopState {
  readonly loopId: string
  /** Whether a page exists after the statically rendered one. */
  readonly hasMore: boolean
  /** Page rendered at publish time. */
  readonly publishedPage: number
  /** Author-configured results-per-page, or null when the host omits it. */
  readonly pageSize: number | null
  /** Total pages, when a host supplies it. Null on stock Instatic. */
  readonly totalPages: number | null
}

/**
 * Find the loops this plugin should manage.
 *
 * `frontend.assets[]` injection is SITE-WIDE — this script loads on every
 * published page — so the selector must be narrow and the no-match case must
 * be free. Passing an explicit id allowlist narrows it further.
 */
export function findManagedLoops(root: ParentNode, allowlist: readonly string[]): Element[] {
  const found = Array.from(root.querySelectorAll(LOOP_SELECTOR))
  if (allowlist.length === 0) return found
  return found.filter((element) => {
    const id = element.getAttribute(ATTR_LOOP_ID)
    return id !== null && allowlist.includes(id)
  })
}

export function readLoopState(element: Element): LoopState | null {
  const loopId = element.getAttribute(ATTR_LOOP_ID)
  if (!loopId) return null
  return {
    loopId,
    hasMore: element.getAttribute(ATTR_HAS_MORE) === 'true',
    publishedPage: positiveInt(element.getAttribute(ATTR_PAGE)) ?? 1,
    pageSize: positiveInt(element.getAttribute(ATTR_PAGE_SIZE)),
    totalPages: positiveInt(element.getAttribute(ATTR_TOTAL)),
  }
}

/**
 * Stop the host's "Load more" button from appearing.
 *
 * Three defences, because script execution order between the host's injected
 * runtime and this plugin's asset is not guaranteed:
 *   1. Flip `data-instatic-loop-has-more` to `"false"` — the host runtime
 *      returns early when it sees that, so if it runs AFTER us it never
 *      attaches a button at all.
 *   2. Remove any button already attached, for when it ran BEFORE us.
 *   3. Observe the wrapper and remove any button added later.
 *
 * Returns a disposer so tests (and any future teardown) can stop observing.
 *
 * The companion CSS rule keyed on `[data-instatic-pager-managed]` is a fourth,
 * purely visual guard. It is scoped to that attribute on purpose: if this
 * script never runs, the attribute is never set, the rule never matches, and
 * the site falls back to the host's working Load-more button rather than to a
 * listing with no way forward.
 */
export function suppressLoadMore(element: Element): () => void {
  element.setAttribute(ATTR_MANAGED, 'true')
  element.setAttribute(ATTR_HAS_MORE, 'false')
  removeLoadMoreButtons(element)

  if (typeof MutationObserver === 'undefined') return () => {}
  const observer = new MutationObserver(() => removeLoadMoreButtons(element))
  observer.observe(element, { childList: true, subtree: true })
  return () => observer.disconnect()
}

export function removeLoadMoreButtons(element: Element): void {
  for (const button of Array.from(element.querySelectorAll(LOAD_MORE_SELECTOR))) {
    button.remove()
  }
}

function positiveInt(raw: string | null): number | null {
  if (raw === null || !/^\d+$/.test(raw.trim())) return null
  const value = Number.parseInt(raw.trim(), 10)
  return value >= 1 ? value : null
}
