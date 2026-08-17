import { describe, expect, test } from 'bun:test'
import { probeHasMore, ProbeError, type FetchLike } from '../frontend/lib/probe'

function respondWith(body: unknown, status = 200): FetchLike {
  return async () =>
    new Response(JSON.stringify(body), {
      status,
      headers: { 'content-type': 'application/json' },
    })
}

describe('probeHasMore', () => {
  test('reads hasMore from the host response shape', async () => {
    // The live endpoint answers exactly these three keys — no totalItems.
    const body = { html: '<article>post</article>', hasMore: true, pageNumber: 2 }
    expect(await probeHasMore('/_instatic/loop/L1?page=2', respondWith(body))).toBe(true)
  })

  test('reports false on the last page', async () => {
    const body = { html: '<article>post</article>', hasMore: false, pageNumber: 2 }
    expect(await probeHasMore('/x', respondWith(body))).toBe(false)
  })

  test('treats a missing or non-boolean hasMore as false', async () => {
    expect(await probeHasMore('/x', respondWith({ html: '' }))).toBe(false)
    expect(await probeHasMore('/x', respondWith({ hasMore: 'true' }))).toBe(false)
  })

  test('sends the headers the host runtime sends', async () => {
    let seen: RequestInit | undefined
    const spy: FetchLike = async (_url, init) => {
      seen = init
      return new Response(JSON.stringify({ hasMore: false }))
    }
    await probeHasMore('/x', spy)
    expect(seen?.credentials).toBe('same-origin')
    expect((seen?.headers as Record<string, string>).accept).toBe('application/json')
  })

  test('throws on a non-OK status, carrying it for diagnostics', async () => {
    // 400 is what the host returns for a loop that is not in infinite mode.
    const failing = probeHasMore('/x', respondWith({ error: 'Loop is not in infinite mode' }, 400))
    await expect(failing).rejects.toThrow(ProbeError)
    await expect(failing).rejects.toThrow('failed with 400')
  })

  test('throws when the payload is not an object', async () => {
    await expect(probeHasMore('/x', respondWith('nope'))).rejects.toThrow(ProbeError)
    await expect(probeHasMore('/x', respondWith(null))).rejects.toThrow(ProbeError)
  })
})
