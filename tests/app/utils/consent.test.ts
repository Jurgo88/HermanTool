// D-98 (#385): a stored cookie choice counts only when it is this version's
// and well-formed; anything else is "not asked yet", never "granted".
import { describe, expect, it } from 'vitest'
import {
  CONSENT_VERSION,
  OPTIONAL_CONSENT_CATEGORIES,
  consentForAll,
  consentOf,
  parseStoredConsent,
} from '../../../app/utils/consent'

const now = new Date('2026-12-23T03:00:00Z')

describe('consent choices (D-98)', () => {
  it('grants or refuses every optional category at once', () => {
    for (const c of OPTIONAL_CONSENT_CATEGORIES) {
      expect(consentForAll(true, now).categories[c]).toBe(true)
      expect(consentForAll(false, now).categories[c]).toBe(false)
    }
  })

  it('treats a category left out as refused', () => {
    expect(consentOf({}, now).categories.maps).toBe(false)
  })

  it('reads back what was stored', () => {
    const stored = JSON.stringify(consentOf({ maps: true }, now))
    expect(parseStoredConsent(stored)).toEqual(consentOf({ maps: true }, now))
  })

  it.each([
    ['nothing', null],
    ['garbage', 'not json'],
    [
      'an older version',
      JSON.stringify({ ...consentForAll(true, now), version: CONSENT_VERSION - 1 }),
    ],
    [
      'a missing category',
      JSON.stringify({ version: CONSENT_VERSION, decidedAt: now.toISOString(), categories: {} }),
    ],
    [
      'a non-boolean value',
      JSON.stringify({
        version: CONSENT_VERSION,
        decidedAt: now.toISOString(),
        categories: { maps: 'yes' },
      }),
    ],
  ])('asks again for %s', (_, raw) => {
    expect(parseStoredConsent(raw)).toBeNull()
  })
})
