import { describe, expect, it } from 'vitest'
import { listWindowOf, parseSearchQuery } from '../../../server/utils/admin-search'

describe('parseSearchQuery (#318)', () => {
  it('refuses a query too short to be useful', () => {
    expect(parseSearchQuery('')).toBeNull()
    expect(parseSearchQuery(' a ')).toBeNull()
  })

  it('escapes ilike wildcards in the Operator’s text', () => {
    expect(parseSearchQuery('50%_off')!.pattern).toBe('%50\\%\\_off%')
  })

  it('reads a phone number from its digits, from three on', () => {
    expect(parseSearchQuery('+421 900')!.phonePattern).toBe('%421900%')
    expect(parseSearchQuery('Ján 12')!.phonePattern).toBeNull()
  })

  it('reads "123" and "#123" as a ReservationGroup number, nothing else', () => {
    expect(parseSearchQuery('123')!.groupId).toBe(123)
    expect(parseSearchQuery('#123')!.groupId).toBe(123)
    expect(parseSearchQuery('HT-123')!.groupId).toBeNull()
  })

  it('matches an AssetTag code by its prefix', () => {
    expect(parseSearchQuery('HT-00')!.tagPrefix).toBe('HT-00%')
  })
})

describe('listWindowOf (#318, S-30)', () => {
  it('lists a group over its own days', () => {
    expect(listWindowOf('2026-12-10', '2026-12-12')).toEqual({
      from: '2026-12-10',
      to: '2026-12-12',
    })
  })

  it('caps the window at S-30’s 92-day custom range', () => {
    expect(listWindowOf('2026-01-01', '2026-12-31')).toEqual({
      from: '2026-01-01',
      to: '2026-04-02',
    })
  })
})
