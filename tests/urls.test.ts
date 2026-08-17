import { describe, expect, test } from 'bun:test'
import {
  buildFragmentUrl,
  buildPageHref,
  loopPageParam,
  readPageFromSearch,
} from '../frontend/lib/urls'

const LOOP = 'Oz1G1FKV5FyxdlFDNKeZP'
const blog = { pathname: '/blog', search: '', hash: '' }

describe('loopPageParam', () => {
  test('matches the host key shape `loop_<id>_page`', () => {
    expect(loopPageParam(LOOP)).toBe(`loop_${LOOP}_page`)
    // The host recognises the parameter with /^loop_.+_page$/.
    expect(/^loop_.+_page$/.test(loopPageParam(LOOP))).toBe(true)
  })
})

describe('readPageFromSearch', () => {
  test('reads the page for the requested loop', () => {
    expect(readPageFromSearch(`?loop_${LOOP}_page=4`, LOOP)).toBe(4)
  })

  test('ignores another loop’s page state', () => {
    expect(readPageFromSearch('?loop_other_page=7', LOOP)).toBe(1)
  })

  test('defaults to page 1 when absent', () => {
    expect(readPageFromSearch('', LOOP)).toBe(1)
    expect(readPageFromSearch('?utm_source=x', LOOP)).toBe(1)
  })

  test.each([['abc'], ['2.5'], ['-3'], ['0'], ['2abc'], ['']])(
    'falls back to page 1 for %p',
    (value) => {
      expect(readPageFromSearch(`?loop_${LOOP}_page=${value}`, LOOP)).toBe(1)
    },
  )
})

describe('buildPageHref', () => {
  test('page 1 drops the parameter entirely', () => {
    expect(buildPageHref(1, { ...blog, search: `?loop_${LOOP}_page=3` }, LOOP)).toBe('/blog')
  })

  test('later pages set the host parameter', () => {
    expect(buildPageHref(2, blog, LOOP)).toBe(`/blog?loop_${LOOP}_page=2`)
  })

  test('preserves unrelated query parameters', () => {
    const href = buildPageHref(2, { ...blog, search: '?utm_source=news' }, LOOP)
    expect(href).toContain('utm_source=news')
    expect(href).toContain(`loop_${LOOP}_page=2`)
  })

  test('leaves a second loop’s page state untouched', () => {
    const href = buildPageHref(3, { ...blog, search: '?loop_other_page=5' }, LOOP)
    expect(href).toContain('loop_other_page=5')
    expect(href).toContain(`loop_${LOOP}_page=3`)
  })

  test('replaces rather than appends an existing value', () => {
    const href = buildPageHref(9, { ...blog, search: `?loop_${LOOP}_page=2` }, LOOP)
    expect(href).toBe(`/blog?loop_${LOOP}_page=9`)
  })

  test('preserves the hash', () => {
    expect(buildPageHref(2, { ...blog, hash: '#posts' }, LOOP)).toBe(
      `/blog?loop_${LOOP}_page=2#posts`,
    )
  })

  test('always yields a path-relative URL, never an absolute scheme', () => {
    expect(buildPageHref(2, blog, LOOP)).toStartWith('/')
  })
})

describe('buildFragmentUrl', () => {
  test('builds the host fragment endpoint URL', () => {
    expect(buildFragmentUrl('/_instatic/loop/', LOOP, 3, '/blog')).toBe(
      `/_instatic/loop/${LOOP}?page=3&pagePath=%2Fblog`,
    )
  })

  test('tolerates a base without a trailing slash', () => {
    expect(buildFragmentUrl('/_instatic/loop', LOOP, 2, '/blog')).toContain(
      `/_instatic/loop/${LOOP}?page=2`,
    )
  })

  test('encodes a loop id containing URL-significant characters', () => {
    expect(buildFragmentUrl('/_instatic/loop/', 'a/b?c', 1, '/blog')).toContain('a%2Fb%3Fc')
  })
})
