/**
 * Pure pagination model.
 *
 * Turns `(currentPage, totalPages, hasNext)` into the ordered list of controls
 * a numbered pager should render. No DOM, no network, no globals — so the
 * windowing/ellipsis rules can be tested exhaustively.
 *
 * `totalPages: null` is a first-class state, not an error. The Instatic loop
 * fragment endpoint does not report a total (see README → "Why discovery
 * exists"), so the pager paints a provisional strip immediately and re-paints
 * once discovery resolves. Modelling "unknown" explicitly is what keeps that
 * two-phase render out of the DOM layer.
 */

/** One rendered control in the pager strip. */
export type PagerItem =
  /** "Previous" control. `page === null` renders it disabled (we are on page 1). */
  | { readonly kind: 'prev'; readonly page: number | null }
  /** A numbered page link. */
  | { readonly kind: 'page'; readonly page: number; readonly current: boolean }
  /** A gap in the number run — rendered as an inert "…". */
  | { readonly kind: 'ellipsis' }
  /** "Next" control. `page === null` renders it disabled (no further pages). */
  | { readonly kind: 'next'; readonly page: number | null }

export interface PagerModelInput {
  /** 1-based page currently displayed. Clamped into range. */
  readonly currentPage: number
  /** Total page count, or `null` while discovery is still running. */
  readonly totalPages: number | null
  /**
   * Whether a page after `currentPage` exists. Only consulted when
   * `totalPages` is null; otherwise it is derived from the total.
   */
  readonly hasNext: boolean
  /** How many numbered pages to show either side of the current page. */
  readonly window: number
}

/**
 * Build the ordered control list.
 *
 * Returns an EMPTY array when there is nothing to paginate (a single page, or
 * an unknown total with no next page). Callers treat empty as "render no
 * pager at all" rather than rendering an empty `<nav>`, which would be a
 * landmark with no content.
 */
export function buildPagerModel(input: PagerModelInput): PagerItem[] {
  const { totalPages } = input
  const window = Math.max(0, Math.floor(input.window))

  if (totalPages === null) return buildProvisional(input)

  const total = Math.max(1, Math.floor(totalPages))
  if (total < 2) return []

  const current = clamp(Math.floor(input.currentPage), 1, total)

  const items: PagerItem[] = [{ kind: 'prev', page: current > 1 ? current - 1 : null }]
  for (const page of numberRun(current, total, window)) {
    items.push(page === null ? { kind: 'ellipsis' } : { kind: 'page', page, current: page === current })
  }
  items.push({ kind: 'next', page: current < total ? current + 1 : null })
  return items
}

/**
 * Provisional strip shown while the total is unknown: Prev, the current page
 * number, and Next. Deliberately omits speculative numbers — showing "1 2 3"
 * before we know page 3 exists would produce links that 404-equivalent into an
 * empty result set.
 */
function buildProvisional(input: PagerModelInput): PagerItem[] {
  const current = Math.max(1, Math.floor(input.currentPage))
  if (current === 1 && !input.hasNext) return []
  return [
    { kind: 'prev', page: current > 1 ? current - 1 : null },
    { kind: 'page', page: current, current: true },
    { kind: 'next', page: input.hasNext ? current + 1 : null },
  ]
}

/**
 * The number run: always the first and last page, plus `window` pages either
 * side of the current one, with `null` marking each collapsed gap.
 *
 * A gap is only collapsed when it hides MORE THAN ONE page — replacing a
 * single hidden page with "…" costs the reader a click and saves no space, so
 * `1 … 3 4 5` is emitted as `1 2 3 4 5`.
 */
function numberRun(current: number, total: number, window: number): Array<number | null> {
  const shown = new Set<number>([1, total])
  for (let page = current - window; page <= current + window; page++) {
    if (page >= 1 && page <= total) shown.add(page)
  }

  const sorted = [...shown].sort((a, b) => a - b)
  const run: Array<number | null> = []
  let previous = 0
  for (const page of sorted) {
    const gap = page - previous - 1
    if (previous !== 0 && gap > 0) {
      // Gap of exactly one page: emit the page instead of an ellipsis.
      if (gap === 1) run.push(previous + 1)
      else run.push(null)
    }
    run.push(page)
    previous = page
  }
  return run
}

function clamp(value: number, min: number, max: number): number {
  if (Number.isNaN(value)) return min
  return Math.min(max, Math.max(min, value))
}
