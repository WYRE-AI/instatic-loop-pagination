import { describe, expect, test } from 'bun:test'
import { buildPagerModel, type PagerItem } from '../frontend/lib/pageModel'

/** Compact rendering of a model, for readable expectations. */
function sketch(items: readonly PagerItem[]): string {
  return items
    .map((item) => {
      switch (item.kind) {
        case 'prev':
          return item.page === null ? '[prev]' : `<${item.page}`
        case 'next':
          return item.page === null ? '[next]' : `>${item.page}`
        case 'ellipsis':
          return '…'
        case 'page':
          return item.current ? `(${item.page})` : `${item.page}`
      }
    })
    .join(' ')
}

const base = { window: 2, hasNext: true }

describe('buildPagerModel — known total', () => {
  test('renders nothing when there is only one page', () => {
    expect(buildPagerModel({ ...base, currentPage: 1, totalPages: 1 })).toEqual([])
  })

  test('renders every page when the run fits inside the window', () => {
    const model = buildPagerModel({ ...base, currentPage: 1, totalPages: 3 })
    expect(sketch(model)).toBe('[prev] (1) 2 3 >2')
  })

  test('marks exactly one page as current', () => {
    const model = buildPagerModel({ ...base, currentPage: 2, totalPages: 3 })
    expect(model.filter((item) => item.kind === 'page' && item.current)).toHaveLength(1)
    expect(sketch(model)).toBe('<1 1 (2) 3 >3')
  })

  test('disables previous on the first page and next on the last', () => {
    expect(sketch(buildPagerModel({ ...base, currentPage: 1, totalPages: 5 }))).toBe(
      '[prev] (1) 2 3 4 5 >2',
    )
    expect(sketch(buildPagerModel({ ...base, currentPage: 5, totalPages: 5 }))).toBe(
      '<4 1 2 3 4 (5) [next]',
    )
  })

  test('collapses both gaps around a middle page', () => {
    expect(sketch(buildPagerModel({ ...base, currentPage: 10, totalPages: 20 }))).toBe(
      '<9 1 … 8 9 (10) 11 12 … 20 >11',
    )
  })

  test('collapses only the trailing gap when near the start', () => {
    expect(sketch(buildPagerModel({ ...base, currentPage: 2, totalPages: 20 }))).toBe(
      '<1 1 (2) 3 4 … 20 >3',
    )
  })

  test('prints a lone hidden page instead of an ellipsis that saves nothing', () => {
    // Pages shown are 1 and 3,4,5,6,7 — the single gap at 2 becomes "2".
    expect(sketch(buildPagerModel({ ...base, currentPage: 5, totalPages: 7 }))).toBe(
      '<4 1 2 3 4 (5) 6 7 >6',
    )
  })

  test('a zero window still shows first, current and last', () => {
    expect(sketch(buildPagerModel({ ...base, window: 0, currentPage: 10, totalPages: 20 }))).toBe(
      '<9 1 … (10) … 20 >11',
    )
  })

  test('clamps an out-of-range current page into the run', () => {
    expect(sketch(buildPagerModel({ ...base, currentPage: 99, totalPages: 3 }))).toBe(
      '<2 1 2 (3) [next]',
    )
    expect(sketch(buildPagerModel({ ...base, currentPage: 0, totalPages: 3 }))).toBe(
      '[prev] (1) 2 3 >2',
    )
  })

  test('derives next from the total, ignoring a stale hasNext', () => {
    const model = buildPagerModel({ currentPage: 3, totalPages: 3, hasNext: true, window: 2 })
    expect(sketch(model)).toBe('<2 1 2 (3) [next]')
  })
})

describe('buildPagerModel — unknown total', () => {
  test('shows a provisional strip without speculative page numbers', () => {
    expect(sketch(buildPagerModel({ ...base, currentPage: 1, totalPages: null }))).toBe(
      '[prev] (1) >2',
    )
  })

  test('offers previous once past the first page', () => {
    expect(sketch(buildPagerModel({ ...base, currentPage: 4, totalPages: null }))).toBe(
      '<3 (4) >5',
    )
  })

  test('renders nothing on a lone first page with no next', () => {
    expect(
      buildPagerModel({ currentPage: 1, totalPages: null, hasNext: false, window: 2 }),
    ).toEqual([])
  })

  test('still offers previous on a last page reached directly', () => {
    expect(
      sketch(buildPagerModel({ currentPage: 3, totalPages: null, hasNext: false, window: 2 })),
    ).toBe('<2 (3) [next]')
  })
})
