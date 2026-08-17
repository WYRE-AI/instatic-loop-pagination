import { describe, expect, test } from 'bun:test'
import { buildPagerModel } from '../frontend/lib/pageModel'
import { escapeHtml, renderPager } from '../frontend/lib/markup'

const options = {
  label: 'Blog pagination',
  previousLabel: 'Previous',
  nextLabel: 'Next',
  href: (page: number) => (page === 1 ? '/blog' : `/blog?loop_abc_page=${page}`),
}

function render(currentPage: number, totalPages: number | null, hasNext = true): string {
  return renderPager(
    buildPagerModel({ currentPage, totalPages, hasNext, window: 2 }),
    options,
  )
}

describe('renderPager — accessibility contract', () => {
  test('emits a labelled nav landmark wrapping a list', () => {
    const html = render(2, 5)
    expect(html).toStartWith('<nav class="instatic-pager" aria-label="Blog pagination">')
    expect(html).toContain('<ul class="instatic-pager__list">')
    expect(html).toEndWith('</ul></nav>')
  })

  test('marks the active page with aria-current and nothing else', () => {
    const html = render(3, 5)
    expect(html.match(/aria-current="page"/g)).toHaveLength(1)
    expect(html).toContain('aria-current="page">3</a>')
  })

  test('gives numeric links an accessible name containing the visible text', () => {
    // WCAG 2.5.3 Label in Name: "Page 4" contains the visible "4".
    expect(render(1, 5)).toContain('aria-label="Page 4"')
  })

  test('every enabled control is a real anchor with an href', () => {
    const html = render(3, 5)
    const anchors = html.match(/<a [^>]*>/g) ?? []
    expect(anchors.length).toBeGreaterThan(0)
    for (const anchor of anchors) expect(anchor).toContain('href="')
  })

  test('page 1 links to the bare path, not a ?page=1 duplicate', () => {
    expect(render(3, 5)).toContain('href="/blog" data-instatic-pager-page="1"')
  })

  test('renders unavailable steps as non-focusable spans, not dead links', () => {
    const first = render(1, 5)
    expect(first).toContain('<span class="instatic-pager__link instatic-pager__link--prev')
    expect(first).toContain('aria-disabled="true">Previous</span>')
    expect(first).not.toContain('<a class="instatic-pager__link instatic-pager__link--prev')

    const last = render(5, 5)
    expect(last).toContain('aria-disabled="true">Next</span>')
  })

  test('marks prev and next with rel for agents that still read it', () => {
    const html = render(3, 5)
    expect(html).toContain('rel="prev"')
    expect(html).toContain('rel="next"')
  })

  test('hides the ellipsis from assistive technology', () => {
    const html = render(10, 20)
    expect(html).toContain(
      '<li class="instatic-pager__item instatic-pager__item--gap" aria-hidden="true">&hellip;</li>',
    )
  })

  test('renders an empty string rather than an empty landmark', () => {
    expect(render(1, 1)).toBe('')
    expect(render(1, null, false)).toBe('')
  })

  test('renders the provisional strip while the total is unknown', () => {
    const html = render(1, null)
    expect(html).toContain('aria-current="page">1</a>')
    expect(html).toContain('rel="next"')
    expect(html).not.toContain('&hellip;')
  })
})

describe('renderPager — injection safety', () => {
  test('escapes the author-supplied nav label', () => {
    const html = renderPager(buildPagerModel({ currentPage: 1, totalPages: 3, hasNext: true, window: 2 }), {
      ...options,
      label: '"><script>alert(1)</script>',
    })
    expect(html).not.toContain('<script>')
    expect(html).toContain('aria-label="&quot;&gt;&lt;script&gt;')
  })

  test('escapes hrefs so a hostile URL cannot break out of the attribute', () => {
    const html = renderPager(
      buildPagerModel({ currentPage: 1, totalPages: 3, hasNext: true, window: 2 }),
      { ...options, href: () => '/blog?x="><img src=x onerror=alert(1)>' },
    )
    expect(html).not.toContain('<img')
    expect(html).toContain('&quot;&gt;&lt;img')
  })

  test('escapes step labels', () => {
    const html = renderPager(
      buildPagerModel({ currentPage: 2, totalPages: 3, hasNext: true, window: 2 }),
      { ...options, nextLabel: '<b>Next</b>' },
    )
    expect(html).not.toContain('<b>')
    expect(html).toContain('&lt;b&gt;Next&lt;/b&gt;')
  })

  test('escapeHtml covers the five significant characters', () => {
    expect(escapeHtml(`&<>"'`)).toBe('&amp;&lt;&gt;&quot;&#39;')
  })
})
