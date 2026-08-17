import { describe, expect, test } from 'bun:test'
import { DEFAULT_CONFIG, parseConfig } from '../frontend/lib/config'

function reader(attrs: Record<string, string>) {
  return (name: string) => attrs[name] ?? null
}

describe('parseConfig', () => {
  test('returns defaults when no attributes are present', () => {
    expect(parseConfig(reader({}))).toEqual(DEFAULT_CONFIG)
  })

  test('reads every supported attribute', () => {
    const config = parseConfig(
      reader({
        'data-window': '3',
        'data-label': 'Article pagination',
        'data-previous-label': 'Newer',
        'data-next-label': 'Older',
        'data-max-pages': '50',
        'data-endpoint': '/custom/loop/',
        'data-loops': 'alpha, beta ,,gamma',
        'data-cache-seconds': '0',
      }),
    )
    expect(config).toEqual({
      window: 3,
      label: 'Article pagination',
      previousLabel: 'Newer',
      nextLabel: 'Older',
      maxPages: 50,
      endpoint: '/custom/loop/',
      loops: ['alpha', 'beta', 'gamma'],
      cacheSeconds: 0,
    })
  })

  test.each([
    ['data-window', 'abc'],
    ['data-window', '11'],
    ['data-window', '-1'],
    ['data-max-pages', '0'],
    ['data-max-pages', '20000'],
    ['data-cache-seconds', '-5'],
    ['data-cache-seconds', '1.5'],
  ])('falls back when %s is %p', (name, value) => {
    const config = parseConfig(reader({ [name]: value }))
    expect(config).toEqual(DEFAULT_CONFIG)
  })

  test('treats a blank string as unset for text options', () => {
    expect(parseConfig(reader({ 'data-label': '   ' })).label).toBe(DEFAULT_CONFIG.label)
  })

  test('an empty loop allowlist means "manage every loop"', () => {
    expect(parseConfig(reader({ 'data-loops': '' })).loops).toEqual([])
    expect(parseConfig(reader({ 'data-loops': ' , , ' })).loops).toEqual([])
  })

  test('accepts the boundary values of each numeric range', () => {
    const config = parseConfig(
      reader({ 'data-window': '0', 'data-max-pages': '1', 'data-cache-seconds': '86400' }),
    )
    expect(config.window).toBe(0)
    expect(config.maxPages).toBe(1)
    expect(config.cacheSeconds).toBe(86_400)
  })
})
