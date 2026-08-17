/**
 * Pure pager markup.
 *
 * Renders a `PagerItem[]` to an accessible HTML string. Kept separate from the
 * DOM wiring so the exact emitted markup — landmark, list semantics, current
 * page, disabled controls — is asserted by tests rather than eyeballed in a
 * browser.
 *
 * Accessibility contract locked in by `tests/markup.test.ts`:
 *   - `<nav>` landmark with an author-supplied `aria-label`.
 *   - Page links are a real `<ul>` list, so assistive tech announces position
 *     and count.
 *   - The active page carries `aria-current="page"`.
 *   - Every control is a real `<a href>` — middle-click, "open in new tab",
 *     copy-link and crawlers all work without JavaScript intercepting them.
 *   - Unavailable Previous/Next render as non-focusable `<span
 *     aria-disabled="true">` rather than dead links.
 *   - Numeric links get `aria-label="Page N"`, which still CONTAINS the
 *     visible "N" (WCAG 2.5.3 Label in Name).
 */
import type { PagerItem } from './pageModel'

export interface MarkupOptions {
  /** Accessible name for the `<nav>` landmark. */
  readonly label: string
  /** Visible text for the previous control. */
  readonly previousLabel: string
  /** Visible text for the next control. */
  readonly nextLabel: string
  /** Maps a page number to its href. */
  readonly href: (page: number) => string
}

const BLOCK = 'instatic-pager'

/** Escape a value for interpolation into element text or a quoted attribute. */
export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

/**
 * Render the pager. Returns an empty string for an empty model so callers can
 * use the result as a presence check — an empty `<nav>` would be a landmark
 * advertising content that is not there.
 */
export function renderPager(items: readonly PagerItem[], options: MarkupOptions): string {
  if (items.length === 0) return ''

  const body = items.map((item) => renderItem(item, options)).join('')
  return (
    `<nav class="${BLOCK}" aria-label="${escapeHtml(options.label)}">` +
    `<ul class="${BLOCK}__list">${body}</ul>` +
    `</nav>`
  )
}

function renderItem(item: PagerItem, options: MarkupOptions): string {
  switch (item.kind) {
    case 'prev':
      return renderStep(item.page, options.previousLabel, 'prev', options)
    case 'next':
      return renderStep(item.page, options.nextLabel, 'next', options)
    case 'ellipsis':
      // aria-hidden: the gap is a visual affordance. Announcing "ellipsis"
      // between page numbers adds noise without adding information.
      return `<li class="${BLOCK}__item ${BLOCK}__item--gap" aria-hidden="true">&hellip;</li>`
    case 'page': {
      const current = item.current ? ' aria-current="page"' : ''
      const state = item.current ? ` ${BLOCK}__link--current` : ''
      return (
        `<li class="${BLOCK}__item">` +
        `<a class="${BLOCK}__link${state}" href="${escapeHtml(options.href(item.page))}"` +
        ` data-instatic-pager-page="${item.page}" aria-label="Page ${item.page}"${current}>${item.page}</a>` +
        `</li>`
      )
    }
  }
}

function renderStep(
  page: number | null,
  text: string,
  direction: 'prev' | 'next',
  options: MarkupOptions,
): string {
  const label = escapeHtml(text)
  const modifier = `${BLOCK}__link--${direction}`
  if (page === null) {
    return (
      `<li class="${BLOCK}__item">` +
      `<span class="${BLOCK}__link ${modifier} ${BLOCK}__link--disabled" aria-disabled="true">${label}</span>` +
      `</li>`
    )
  }
  return (
    `<li class="${BLOCK}__item">` +
    `<a class="${BLOCK}__link ${modifier}" href="${escapeHtml(options.href(page))}"` +
    ` rel="${direction}" data-instatic-pager-page="${page}" aria-label="${label} page">${label}</a>` +
    `</li>`
  )
}
