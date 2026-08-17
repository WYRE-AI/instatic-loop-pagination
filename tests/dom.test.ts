import { beforeEach, describe, expect, test } from 'bun:test'
import {
  ATTR_HAS_MORE,
  ATTR_MANAGED,
  findManagedLoops,
  readLoopState,
  suppressLoadMore,
} from '../frontend/lib/dom'

/** Markup shaped exactly like Instatic's `renderLoop()` output. */
function infiniteLoop(id: string, extra = ''): string {
  return (
    `<div data-instatic-loop="${id}" data-instatic-loop-page="1"` +
    ` data-instatic-loop-mode="infinite" data-instatic-loop-has-more="true"` +
    ` data-instatic-loop-page-size="5"${extra}><article>post</article></div>`
  )
}

/** A `pagination: 'none'` loop — the host emits no mode/has-more attributes. */
function staticLoop(id: string): string {
  return `<div data-instatic-loop="${id}" data-instatic-loop-page="1"><article>post</article></div>`
}

beforeEach(() => {
  document.body.innerHTML = ''
})

describe('findManagedLoops', () => {
  test('finds infinite loops and ignores static ones', () => {
    document.body.innerHTML = infiniteLoop('a') + staticLoop('b')
    const found = findManagedLoops(document, [])
    expect(found).toHaveLength(1)
    expect(found[0]?.getAttribute('data-instatic-loop')).toBe('a')
  })

  test('returns nothing on a page with no loops — the site-wide no-op path', () => {
    document.body.innerHTML = '<main><p>An ordinary page.</p></main>'
    expect(findManagedLoops(document, [])).toEqual([])
  })

  test('an allowlist narrows the match', () => {
    document.body.innerHTML = infiniteLoop('a') + infiniteLoop('b')
    expect(findManagedLoops(document, ['b']).map((el) => el.getAttribute('data-instatic-loop'))).toEqual([
      'b',
    ])
    expect(findManagedLoops(document, ['missing'])).toEqual([])
  })

  test('an empty allowlist means every infinite loop', () => {
    document.body.innerHTML = infiniteLoop('a') + infiniteLoop('b')
    expect(findManagedLoops(document, [])).toHaveLength(2)
  })
})

describe('readLoopState', () => {
  test('reads the attributes the host actually emits', () => {
    document.body.innerHTML = infiniteLoop('a')
    expect(readLoopState(document.body.firstElementChild!)).toEqual({
      loopId: 'a',
      hasMore: true,
      publishedPage: 1,
      pageSize: 5,
      totalPages: null,
    })
  })

  test('reads a server-rendered later page', () => {
    document.body.innerHTML =
      `<div data-instatic-loop="a" data-instatic-loop-page="2"` +
      ` data-instatic-loop-mode="infinite" data-instatic-loop-has-more="false"` +
      ` data-instatic-loop-page-size="5"></div>`
    expect(readLoopState(document.body.firstElementChild!)).toMatchObject({
      publishedPage: 2,
      hasMore: false,
    })
  })

  test('picks up a total only if a host supplies one', () => {
    document.body.innerHTML = infiniteLoop('a', ' data-instatic-loop-total="7"')
    expect(readLoopState(document.body.firstElementChild!)?.totalPages).toBe(7)
  })

  test('returns null without a loop id', () => {
    document.body.innerHTML = '<div data-instatic-loop=""></div>'
    expect(readLoopState(document.body.firstElementChild!)).toBeNull()
  })
})

describe('suppressLoadMore', () => {
  test('marks the loop and tells the host runtime there is nothing more', () => {
    document.body.innerHTML = infiniteLoop('a')
    const loop = document.body.firstElementChild!
    suppressLoadMore(loop)
    expect(loop.getAttribute(ATTR_MANAGED)).toBe('true')
    // The host runtime returns early on "false", so if it initialises after
    // us it never attaches a button.
    expect(loop.getAttribute(ATTR_HAS_MORE)).toBe('false')
  })

  test('removes a button the host runtime already attached', () => {
    document.body.innerHTML = infiniteLoop('a')
    const loop = document.body.firstElementChild!
    const button = document.createElement('button')
    button.className = 'instatic-loop-load-more'
    loop.appendChild(button)

    suppressLoadMore(loop)
    expect(loop.querySelector('.instatic-loop-load-more')).toBeNull()
  })

  test('removes a button the host runtime attaches later', async () => {
    document.body.innerHTML = infiniteLoop('a')
    const loop = document.body.firstElementChild!
    const dispose = suppressLoadMore(loop)

    const button = document.createElement('button')
    button.setAttribute('data-instatic-loop-load-more', 'a')
    loop.appendChild(button)

    // MutationObserver callbacks are delivered as microtasks.
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(loop.querySelector('[data-instatic-loop-load-more]')).toBeNull()
    dispose()
  })

  test('stops observing once disposed', async () => {
    document.body.innerHTML = infiniteLoop('a')
    const loop = document.body.firstElementChild!
    suppressLoadMore(loop)()

    const button = document.createElement('button')
    button.className = 'instatic-loop-load-more'
    loop.appendChild(button)
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(loop.querySelector('.instatic-loop-load-more')).not.toBeNull()
  })
})
