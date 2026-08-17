import { beforeEach, describe, expect, test } from 'bun:test'
import { attachPager } from '../frontend/lib/controller'
import { DEFAULT_CONFIG, type PagerConfig } from '../frontend/lib/config'
import type { StorageLike } from '../frontend/lib/cache'

const LOOP = 'L1'
const NOW = 1_700_000_000_000

function mount(options: { page?: number; hasMore?: boolean; total?: number } = {}): Element {
  const page = options.page ?? 1
  const hasMore = options.hasMore ?? true
  const total = options.total === undefined ? '' : ` data-instatic-loop-total="${options.total}"`
  document.body.innerHTML =
    `<div data-instatic-loop="${LOOP}" data-instatic-loop-page="${page}"` +
    ` data-instatic-loop-mode="infinite" data-instatic-loop-has-more="${hasMore}"` +
    ` data-instatic-loop-page-size="5"${total}><article>post</article></div>`
  return document.body.firstElementChild!
}

/** In-memory sessionStorage stand-in. */
function memoryStorage(): StorageLike & { data: Map<string, string> } {
  const data = new Map<string, string>()
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => void data.set(key, value),
    removeItem: (key) => void data.delete(key),
  }
}

function deps(overrides: {
  loop: Element
  probe?: (page: number) => Promise<boolean>
  storage?: StorageLike | null
  config?: Partial<PagerConfig>
  search?: string
}) {
  return {
    loop: overrides.loop,
    config: { ...DEFAULT_CONFIG, ...overrides.config },
    location: { pathname: '/blog', search: overrides.search ?? '', hash: '' },
    probe: overrides.probe ?? (async () => false),
    storage: overrides.storage === undefined ? null : overrides.storage,
    now: () => NOW,
    document,
  }
}

beforeEach(() => {
  document.body.innerHTML = ''
})

describe('attachPager — when to act', () => {
  test('does nothing to a single-page loop', () => {
    const loop = mount({ hasMore: false })
    const pager = attachPager(deps({ loop }))
    expect(pager.container).toBeNull()
    // The host's own markup is left exactly as published.
    expect(loop.getAttribute('data-instatic-loop-has-more')).toBe('false')
    expect(loop.hasAttribute('data-instatic-pager-managed')).toBe(false)
  })

  test('inserts the pager as a sibling AFTER the listing', async () => {
    const loop = mount()
    const pager = attachPager(deps({ loop, probe: async (page) => page < 3 }))
    await pager.ready
    expect(loop.nextElementSibling).toBe(pager.container!)
    expect(pager.container!.querySelector('nav')).not.toBeNull()
    // The listing itself is never rewritten — content stays server-rendered.
    expect(loop.querySelector('article')).not.toBeNull()
  })

  test('suppresses the host Load-more button on a loop it manages', () => {
    const loop = mount()
    attachPager(deps({ loop }))
    expect(loop.getAttribute('data-instatic-pager-managed')).toBe('true')
    expect(loop.getAttribute('data-instatic-loop-has-more')).toBe('false')
  })
})

describe('attachPager — page count', () => {
  test('paints a provisional strip first, then the full number run', async () => {
    const loop = mount()
    let resolveProbe!: (value: boolean) => void
    const pending = new Promise<boolean>((resolve) => {
      resolveProbe = resolve
    })
    const pager = attachPager(deps({ loop, probe: () => pending }))

    // Before discovery resolves: Prev / 1 / Next, no speculative numbers.
    expect(pager.container!.textContent).toBe('Previous1Next')
    expect(pager.totalPages).toBeNull()

    resolveProbe(false)
    await pager.ready
    expect(pager.totalPages).toBe(2)
    expect(pager.container!.textContent).toBe('Previous12Next')
  })

  test('uses a host-supplied total and never touches the network', async () => {
    const loop = mount({ total: 4 })
    let probes = 0
    const pager = attachPager(
      deps({
        loop,
        probe: async () => {
          probes += 1
          return true
        },
      }),
    )
    await pager.ready
    expect(probes).toBe(0)
    expect(pager.totalPages).toBe(4)
    expect(pager.container!.textContent).toBe('Previous1234Next')
  })

  test('costs zero probes on a server-rendered last page', async () => {
    const loop = mount({ page: 2, hasMore: false })
    let probes = 0
    const pager = attachPager(
      deps({
        loop,
        probe: async () => {
          probes += 1
          return true
        },
      }),
    )
    await pager.ready
    expect(probes).toBe(0)
    expect(pager.totalPages).toBe(2)
  })

  test('trusts the server-rendered page over a mismatched query string', async () => {
    const loop = mount({ page: 2, hasMore: false })
    const pager = attachPager(
      deps({ loop, search: `?loop_${LOOP}_page=9` }),
    )
    await pager.ready
    const current = pager.container!.querySelector('[aria-current="page"]')
    expect(current?.textContent).toBe('2')
  })

  test('links to the host’s server-rendered page URLs', async () => {
    const loop = mount()
    const pager = attachPager(deps({ loop, probe: async (page) => page < 3 }))
    await pager.ready
    const hrefs = Array.from(pager.container!.querySelectorAll('a')).map((a) =>
      a.getAttribute('href'),
    )
    expect(hrefs).toContain('/blog')
    expect(hrefs).toContain(`/blog?loop_${LOOP}_page=2`)
    expect(hrefs).toContain(`/blog?loop_${LOOP}_page=3`)
  })
})

describe('attachPager — caching', () => {
  test('stores a discovered total and reuses it without probing', async () => {
    const storage = memoryStorage()

    const first = attachPager(deps({ loop: mount(), probe: async (page) => page < 3, storage }))
    await first.ready
    expect(first.totalPages).toBe(3)
    expect(storage.data.size).toBe(1)

    let probes = 0
    const second = attachPager(
      deps({
        loop: mount(),
        storage,
        probe: async () => {
          probes += 1
          return true
        },
      }),
    )
    await second.ready
    expect(probes).toBe(0)
    expect(second.totalPages).toBe(3)
  })

  test('does not cache a truncated count', async () => {
    const storage = memoryStorage()
    const pager = attachPager(
      deps({ loop: mount(), probe: async () => true, storage, config: { maxPages: 4 } }),
    )
    await pager.ready
    expect(pager.totalPages).toBe(4)
    expect(storage.data.size).toBe(0)
  })

  test('honours a disabled cache', async () => {
    const storage = memoryStorage()
    const pager = attachPager(
      deps({ loop: mount(), probe: async (page) => page < 3, storage, config: { cacheSeconds: 0 } }),
    )
    await pager.ready
    expect(storage.data.size).toBe(0)
  })
})

describe('attachPager — failure', () => {
  test('keeps a working Prev/Next strip when discovery fails', async () => {
    const loop = mount()
    const warnings: string[] = []
    const pager = attachPager({
      ...deps({
        loop,
        probe: async () => {
          throw new Error('offline')
        },
      }),
      warn: (message) => void warnings.push(message),
    })
    await pager.ready

    expect(pager.totalPages).toBeNull()
    expect(warnings).toHaveLength(1)
    // Still navigable — the reader can reach page 2.
    expect(pager.container!.querySelector('[rel="next"]')?.getAttribute('href')).toBe(
      `/blog?loop_${LOOP}_page=2`,
    )
  })

  test('survives storage that throws on access', async () => {
    const hostile: StorageLike = {
      getItem: () => {
        throw new Error('denied')
      },
      setItem: () => {
        throw new Error('denied')
      },
      removeItem: () => {},
    }
    const pager = attachPager(
      deps({ loop: mount(), probe: async (page) => page < 2, storage: hostile }),
    )
    await pager.ready
    expect(pager.totalPages).toBe(2)
  })
})
