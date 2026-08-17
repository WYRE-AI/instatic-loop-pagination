/**
 * Per-loop controller — the only stateful piece.
 *
 * Deliberately small, because the hard part is already done by the host: page
 * N is a real server-rendered URL (`urls.ts`), so this plugin never fetches,
 * splices or replaces listing content, and never touches history. Clicking a
 * page link is an ordinary navigation, which is why the back button, "open in
 * new tab", and crawlers all work without a line of code from us.
 *
 * What is left:
 *   1. Stop the host's "Load more" button appearing next to our pager.
 *   2. Paint a provisional strip immediately.
 *   3. Work out how many pages exist, then repaint.
 *
 * Every dependency (clock, storage, network probe, document) is injected so
 * `tests/controller.test.ts` can drive the whole flow deterministically.
 */
import { readCachedTotal, writeCachedTotal, type StorageLike } from './cache'
import type { PagerConfig } from './config'
import { readLoopState, suppressLoadMore } from './dom'
import { discoverTotalPages } from './discovery'
import { buildPagerModel } from './pageModel'
import { renderPager } from './markup'
import { buildPageHref } from './urls'

export interface ControllerLocation {
  readonly pathname: string
  readonly search: string
  readonly hash?: string
}

export interface ControllerDeps {
  readonly loop: Element
  readonly config: PagerConfig
  readonly location: ControllerLocation
  /** Resolves "does a page after `page` exist?" — the network lives here. */
  readonly probe: (page: number) => Promise<boolean>
  readonly storage: StorageLike | null
  readonly now: () => number
  readonly document: Document
  /** Diagnostics sink; defaults to a no-op so published pages stay quiet. */
  readonly warn?: (message: string, error: unknown) => void
}

export interface AttachedPager {
  /** The inserted container, or null when the loop needed no pager. */
  readonly container: Element | null
  /** Total pages once known. Null while discovery is pending or failed. */
  readonly totalPages: number | null
  /** Stops observing for the host's Load-more button. */
  dispose(): void
  /** Resolves when discovery has settled (or immediately if it was free). */
  readonly ready: Promise<void>
}

const CONTAINER_CLASS = 'instatic-pager-host'

/**
 * Attach a numbered pager to one loop wrapper.
 *
 * Returns `container: null` when the loop is a single page — a pager offering
 * only "Page 1" is noise, and leaving the loop untouched means the host's own
 * behaviour is preserved for anything we decline to manage.
 */
export function attachPager(deps: ControllerDeps): AttachedPager {
  const state = readLoopState(deps.loop)
  if (!state) return inert()

  // Nothing to paginate: we are on page 1 and the server says that is all.
  if (state.publishedPage === 1 && !state.hasMore) return inert()

  // Order matters: `suppressLoadMore` overwrites `data-instatic-loop-has-more`
  // with "false" to make the host runtime stand down, so `state` MUST already
  // be read. Swap these two lines and every pager loses its Next link.
  const dispose = suppressLoadMore(deps.loop)

  const container = deps.document.createElement('div')
  container.className = CONTAINER_CLASS
  deps.loop.insertAdjacentElement('afterend', container)

  // The SERVER is the authority on which page is displayed — it rendered this
  // HTML. Trusting `data-instatic-loop-page` over the URL means a stale or
  // hand-edited query string can never desynchronise the highlighted number
  // from the posts actually on screen.
  const currentPage = state.publishedPage

  const href = (page: number) => buildPageHref(page, deps.location, state.loopId)
  const paint = (totalPages: number | null): void => {
    const model = buildPagerModel({
      currentPage,
      totalPages,
      hasNext: state.hasMore,
      window: deps.config.window,
    })
    // `innerHTML` is safe here by construction, and `tests/markup.test.ts`
    // pins it: every interpolated value is either an integer page number or
    // passes through `escapeHtml`. The only externally-influenced input is the
    // href, which `buildPageHref` assembles from `location` into a
    // path-relative URL (never a `javascript:` scheme) with the query
    // re-serialised by `URLSearchParams`, and which is then escaped.
    container.innerHTML = renderPager(model, {
      label: deps.config.label,
      previousLabel: deps.config.previousLabel,
      nextLabel: deps.config.nextLabel,
      href,
    })
  }

  let totalPages: number | null = null
  const handle = (ready: Promise<void>): AttachedPager => ({
    container,
    get totalPages() {
      return totalPages
    },
    dispose,
    ready,
  })

  // A host that emits the total (see upstream/) makes this free; so does a
  // warm session cache. Either way we skip straight to the final paint.
  const known =
    state.totalPages ??
    readCachedTotal(deps.storage, state.loopId, deps.config.cacheSeconds, deps.now())
  if (known !== null) {
    totalPages = known
    paint(known)
    return handle(Promise.resolve())
  }

  paint(null)

  const ready = discoverTotalPages({
    probe: deps.probe,
    seed: seedFromState(state.publishedPage, state.hasMore),
    maxPages: deps.config.maxPages,
  })
    .then((result) => {
      totalPages = result.totalPages
      paint(result.totalPages)
      // A truncated result is a floor, not the answer — caching it would
      // freeze the wrong page count in for the whole session.
      if (!result.truncated) {
        writeCachedTotal(
          deps.storage,
          state.loopId,
          result.totalPages,
          deps.config.cacheSeconds,
          deps.now(),
        )
      }
    })
    .catch((error: unknown) => {
      // Leave the provisional Prev/Next strip in place — it is still a working
      // pager, just without the full number run.
      deps.warn?.('[instatic-pager] page discovery failed', error)
    })

  return handle(ready)
}

/**
 * Everything the current render already proves, so discovery never pays for it.
 *
 * If the server rendered page N with items in it, then by the monotonicity of
 * `hasMore` every page before N is full — hence `true` for `1..N-1`. Page N's
 * own answer comes from the markup. On a two-page blog this makes discovery
 * cost ZERO requests when the reader is on page 2, and one when on page 1.
 *
 * The premise holds because a loop with no items renders no wrapper at all
 * (`renderLoop()` returns an empty string), so a wrapper we can see is a page
 * that had content.
 */
function seedFromState(publishedPage: number, hasMore: boolean): Map<number, boolean> {
  const seed = new Map<number, boolean>()
  for (let page = 1; page < publishedPage; page++) seed.set(page, true)
  seed.set(publishedPage, hasMore)
  return seed
}

function inert(): AttachedPager {
  return { container: null, totalPages: null, dispose: () => {}, ready: Promise.resolve() }
}
