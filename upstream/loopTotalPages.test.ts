/**
 * Verification for `0001-emit-loop-total-pages.patch`.
 *
 * This test belongs to the CMS, not to this plugin — it imports the Instatic
 * publisher's own fixtures. Copy it into a patched checkout at
 * `src/__tests__/publisher/` and run it there:
 *
 *   cp upstream/loopTotalPages.test.ts .instatic/src/__tests__/publisher/
 *   cd .instatic && bun test src/__tests__/publisher/loopTotalPages.test.ts
 *
 * `bun run test` in this repo is scoped to `tests/` and does not collect it.
 */
import { describe, expect, it } from 'bun:test'
import { makeModule, makePage, makeRegistry, makeSite } from './helpers'
import { publishPage, type ResolvedLoopRenderData } from '@core/publisher'
import type { LoopItem } from '@core/loops/types'

const textModule = makeModule('base.text', {
  render: (props) => ({ html: `<p>${String((props as { text: string }).text)}</p>` }),
})
const bodyModule = makeModule('base.body', {
  canHaveChildren: true,
  render: (_props, children) => ({ html: `<main>${children.join('')}</main>` }),
})
const loopModule = makeModule('base.loop', {
  canHaveChildren: true,
  render: () => ({ html: '<!-- loop default render hit -->' }),
})
const registry = makeRegistry({
  'base.body': bodyModule,
  'base.text': textModule,
  'base.loop': loopModule,
})

function item(id: string): LoopItem {
  return { id, fields: { title: id } }
}

function render(props: Record<string, unknown>, data: ResolvedLoopRenderData): string {
  const page = makePage({
    root: { moduleId: 'base.body', children: ['loop'] },
    loop: { moduleId: 'base.loop', children: ['card'], props },
    card: {
      moduleId: 'base.text',
      props: { text: '' },
      dynamicBindings: { text: { source: 'currentEntry', field: 'title' } },
    },
  })
  return publishPage(page, makeSite(), registry, { loopData: new Map([['loop', data]]) }).html
}

describe('data-instatic-loop-total', () => {
  it('emits ceil(totalItems / pageSize)', () => {
    const html = render(
      { pagination: 'infinite', pageSize: 5 },
      { items: [item('a')], totalItems: 26, pageNumber: 1, hasMore: true },
    )
    expect(html).toContain('data-instatic-loop-total="6"')
  })

  it('subtracts the author offset', () => {
    const html = render(
      { pagination: 'infinite', pageSize: 5, offset: 6 },
      { items: [item('a')], totalItems: 26, pageNumber: 1, hasMore: true },
    )
    // 26 - 6 = 20 reachable items, 20 / 5 = 4 pages.
    expect(html).toContain('data-instatic-loop-total="4"')
  })

  it('reports one page rather than zero for an exhausted listing', () => {
    const html = render(
      { pagination: 'infinite', pageSize: 5 },
      { items: [item('a')], totalItems: 0, pageNumber: 1, hasMore: false },
    )
    expect(html).toContain('data-instatic-loop-total="1"')
  })

  it('survives a nonsense pageSize instead of dividing by zero', () => {
    const html = render(
      { pagination: 'infinite', pageSize: 0 },
      { items: [item('a')], totalItems: 26, pageNumber: 1, hasMore: true },
    )
    expect(html).toContain('data-instatic-loop-total="1"')
    expect(html).not.toContain('Infinity')
    expect(html).not.toContain('NaN')
  })

  it('is absent for a non-infinite loop', () => {
    const html = render(
      { pagination: 'none' },
      { items: [item('a')], totalItems: 26, pageNumber: 1, hasMore: false },
    )
    expect(html).not.toContain('data-instatic-loop-total')
  })
})
