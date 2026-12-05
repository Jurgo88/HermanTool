// D-74 (#271): the best-effort limit on address suggestions.
import { describe, expect, it } from 'vitest'
import { createSuggestLimiter } from '../../../server/utils/address-suggest-limit'

describe('createSuggestLimiter', () => {
  it('allows up to the maximum per window, per visitor, then refuses', () => {
    const limiter = createSuggestLimiter({ windowMs: 1000, max: 2 })
    expect(limiter.allow('1.1.1.1', 0)).toBe(true)
    expect(limiter.allow('1.1.1.1', 10)).toBe(true)
    expect(limiter.allow('1.1.1.1', 20)).toBe(false)
    expect(limiter.allow('2.2.2.2', 20)).toBe(true)
  })

  it('starts a fresh window once the old one has passed', () => {
    const limiter = createSuggestLimiter({ windowMs: 1000, max: 1 })
    expect(limiter.allow('1.1.1.1', 0)).toBe(true)
    expect(limiter.allow('1.1.1.1', 999)).toBe(false)
    expect(limiter.allow('1.1.1.1', 1000)).toBe(true)
  })
})
