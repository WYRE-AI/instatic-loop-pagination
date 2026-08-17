import { describe, expect, test } from 'bun:test'
import { readCachedTotal, writeCachedTotal, type StorageLike } from '../frontend/lib/cache'

const NOW = 1_700_000_000_000
const KEY = 'instatic-pager:total:L1'

function memory(seed: Record<string, string> = {}): StorageLike & { data: Map<string, string> } {
  const data = new Map(Object.entries(seed))
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => void data.set(key, value),
    removeItem: (key) => void data.delete(key),
  }
}

describe('writeCachedTotal / readCachedTotal', () => {
  test('round-trips a total', () => {
    const storage = memory()
    writeCachedTotal(storage, 'L1', 7, 300, NOW)
    expect(storage.data.has(KEY)).toBe(true)
    expect(readCachedTotal(storage, 'L1', 300, NOW)).toBe(7)
  })

  test('keys entries per loop', () => {
    const storage = memory()
    writeCachedTotal(storage, 'L1', 7, 300, NOW)
    expect(readCachedTotal(storage, 'L2', 300, NOW)).toBeNull()
  })

  test('expires once the TTL has passed', () => {
    const storage = memory()
    writeCachedTotal(storage, 'L1', 7, 300, NOW)
    expect(readCachedTotal(storage, 'L1', 300, NOW + 299_999)).toBe(7)
    expect(readCachedTotal(storage, 'L1', 300, NOW + 300_001)).toBeNull()
  })

  test('a zero TTL disables both sides', () => {
    const storage = memory()
    writeCachedTotal(storage, 'L1', 7, 0, NOW)
    expect(storage.data.size).toBe(0)
    expect(readCachedTotal(memory({ [KEY]: JSON.stringify({ totalPages: 7, at: NOW }) }), 'L1', 0, NOW)).toBeNull()
  })

  test('a missing storage is a no-op, not a crash', () => {
    expect(() => writeCachedTotal(null, 'L1', 7, 300, NOW)).not.toThrow()
    expect(readCachedTotal(null, 'L1', 300, NOW)).toBeNull()
  })

  test.each([
    ['not json', 'nonsense'],
    ['not an object', '42'],
    ['null', 'null'],
    ['missing totalPages', JSON.stringify({ at: NOW })],
    ['missing timestamp', JSON.stringify({ totalPages: 7 })],
    ['non-numeric total', JSON.stringify({ totalPages: 'seven', at: NOW })],
    ['zero total', JSON.stringify({ totalPages: 0, at: NOW })],
    ['infinite total', JSON.stringify({ totalPages: null, at: NOW })],
  ])('rejects a corrupt entry (%s)', (_label, raw) => {
    expect(readCachedTotal(memory({ [KEY]: raw }), 'L1', 300, NOW)).toBeNull()
  })

  test('degrades quietly when storage access throws', () => {
    const hostile: StorageLike = {
      getItem: () => {
        throw new Error('denied')
      },
      setItem: () => {
        throw new Error('denied')
      },
      removeItem: () => {},
    }
    expect(readCachedTotal(hostile, 'L1', 300, NOW)).toBeNull()
    expect(() => writeCachedTotal(hostile, 'L1', 7, 300, NOW)).not.toThrow()
  })
})
