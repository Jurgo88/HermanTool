import { describe, expect, it } from 'vitest'
import {
  OnSitePaymentLimitReachedError,
  MAX_ACTIVE_ON_SITE_GROUPS_PER_CONTACT,
  assertOnSiteGroupLimitForContact,
  contactsMatch,
  normaliseEmail,
  normalisePhone,
} from '../../../../server/contexts/customer-identity-compliance/contact'

describe('contact normalisation (D-65 limit, D-14 no accounts)', () => {
  it('ignores case and surrounding space in an e-mail', () => {
    expect(normaliseEmail('  Jana.Novakova@Example.SK ')).toBe('jana.novakova@example.sk')
  })

  it('reads Slovak numbers in the forms people type them as one', () => {
    for (const typed of [
      '+421 900 123 456',
      '00421900123456',
      '0900 123 456',
      '900123456',
      '+421-900-123-456',
    ]) {
      expect(normalisePhone(typed)).toBe('+421900123456')
    }
  })

  it('keeps a foreign number distinct', () => {
    expect(normalisePhone('+420 601 123 456')).toBe('+420601123456')
    expect(normalisePhone('+420 601 123 456')).not.toBe(normalisePhone('+421 601 123 456'))
  })
})

describe('at most three active on-site ReservationGroups per contact (D-65, D-85)', () => {
  const jana = { email: 'jana@example.sk', phone: '+421900123456' }
  const other = { email: 'peter@example.sk', phone: '+421911222333' }

  it('limits to three', () => {
    expect(MAX_ACTIVE_ON_SITE_GROUPS_PER_CONTACT).toBe(3)
  })

  it('accepts a contact with two active groups', () => {
    expect(() =>
      assertOnSiteGroupLimitForContact({ email: 'jana@example.sk', phone: '' }, [
        jana,
        jana,
        other,
      ]),
    ).not.toThrow()
  })

  it('refuses a third match by e-mail in another case', () => {
    expect(() =>
      assertOnSiteGroupLimitForContact({ email: 'JANA@example.sk', phone: '+421911000000' }, [
        jana,
        jana,
        jana,
      ]),
    ).toThrow(OnSitePaymentLimitReachedError)
  })

  it('counts phone matches in another format, under another e-mail', () => {
    expect(() =>
      assertOnSiteGroupLimitForContact({ email: 'iny@example.sk', phone: '0900 123 456' }, [
        jana,
        { email: 'x@example.sk', phone: '900123456' },
        { email: 'y@example.sk', phone: '00421900123456' },
      ]),
    ).toThrow(OnSitePaymentLimitReachedError)
  })

  it('accepts a contact while only others are at the limit', () => {
    expect(() =>
      assertOnSiteGroupLimitForContact({ email: 'nova@example.sk', phone: '0905 444 555' }, [
        jana,
        jana,
        jana,
        other,
        other,
        other,
      ]),
    ).not.toThrow()
  })

  it('never matches on an empty phone', () => {
    expect(contactsMatch({ email: 'a@x.sk', phone: '' }, { email: 'b@x.sk', phone: ' ' })).toBe(
      false,
    )
  })
})
