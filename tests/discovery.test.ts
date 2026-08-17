import { describe, expect, test } from 'bun:test'
import { discoverTotalPages } from '../frontend/lib/discovery'

/**
 * A server with `total` pages. `hasMore(n)` is true while pages remain after
 * `n`, which is exactly the monotone predicate the real endpoint exposes.
 */
function server(total: number) {
  const asked: number[] = []
  return {
    asked,
    probe: async (page: number) => {
      asked.push(page)
      return page < total
    },
  }
}

describe('discoverTotalPages', () => {
  test('stops immediately when page 1 is the only page', async () => {
    const { probe, asked } = server(1)
    const result = await discoverTotalPages({ probe, maxPages: 200 })
    expect(result).toMatchObject({ totalPages: 1, truncated: false })
    expect(asked).toEqual([1])
  })

  test('finds the exact total for every size up to 64', async () => {
    for (let total = 1; total <= 64; total++) {
      const { probe } = server(total)
      const result = await discoverTotalPages({ probe, maxPages: 10_000 })
      expect({ total, found: result.totalPages }).toEqual({ total, found: total })
      expect(result.truncated).toBe(false)
    }
  })

  test('costs one request on a two-page listing seeded from the markup', async () => {
    const { probe, asked } = server(2)
    const result = await discoverTotalPages({
      probe,
      seed: new Map([[1, true]]),
      maxPages: 200,
    })
    expect(result.totalPages).toBe(2)
    expect(result.probes).toBe(1)
    expect(asked).toEqual([2])
  })

  test('costs ZERO requests when the reader is already on the last page', async () => {
    // Seeded the way the controller does it from a server-rendered page 2:
    // page 1 must be full, and page 2 reports no more.
    const { probe, asked } = server(2)
    const result = await discoverTotalPages({
      probe,
      seed: new Map([
        [1, true],
        [2, false],
      ]),
      maxPages: 200,
    })
    expect(result.totalPages).toBe(2)
    expect(result.probes).toBe(0)
    expect(asked).toEqual([])
  })

  test('stays logarithmic rather than walking the pages', async () => {
    const { probe, asked } = server(500)
    const result = await discoverTotalPages({ probe, maxPages: 10_000 })
    expect(result.totalPages).toBe(500)
    // A linear walk would be 500. Exponential + binary is ~2*log2(500).
    expect(asked.length).toBeLessThan(24)
  })

  test('never probes the same page twice', async () => {
    const { probe, asked } = server(377)
    await discoverTotalPages({ probe, maxPages: 10_000 })
    expect(new Set(asked).size).toBe(asked.length)
  })

  test('reports the cap honestly when the listing exceeds maxPages', async () => {
    const { probe, asked } = server(1000)
    const result = await discoverTotalPages({ probe, maxPages: 16 })
    expect(result).toMatchObject({ totalPages: 16, truncated: true })
    expect(Math.max(...asked)).toBeLessThanOrEqual(16)
  })

  test('is exact, not truncated, when the total equals maxPages', async () => {
    const { probe } = server(16)
    const result = await discoverTotalPages({ probe, maxPages: 16 })
    expect(result).toMatchObject({ totalPages: 16, truncated: false })
  })

  test('handles a maxPages of 1', async () => {
    const { probe } = server(50)
    const result = await discoverTotalPages({ probe, maxPages: 1 })
    expect(result).toMatchObject({ totalPages: 1, truncated: true })
  })

  test('propagates probe failures instead of inventing a total', async () => {
    const boom = async () => {
      throw new Error('offline')
    }
    await expect(discoverTotalPages({ probe: boom, maxPages: 200 })).rejects.toThrow('offline')
  })
})
