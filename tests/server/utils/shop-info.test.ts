// D-59 (#301, #302, #303): what a Visitor may see of the Tenant settings,
// and the rule for the public phone and e-mail.
import { describe, expect, it } from 'vitest'
import {
  InvalidPublicContactError,
  mapyLinkOf,
  normalisePublicContact,
  openingHoursClockOf,
  shopInfoOf,
} from '../../../server/utils/shop-info'
import type { TenantSettings } from '../../../server/utils/tenant-settings'

function settings(overrides: Partial<TenantSettings> = {}): TenantSettings {
  return {
    onlinePaymentDiscountBasisPoints: 500,
    deliveryFlatFee: { amount: 500, currency: 'EUR' },
    deliveryPerKmRate: { amount: 150, currency: 'EUR' },
    deliveryOriginAddress: 'Májová 103, 956 21 Jacovce',
    deliveryOriginPosition: { lon: 18.15, lat: 48.59 },
    deliveryMaxDistanceKm: 40,
    recommendationMonthlyCap: { amount: 1000, currency: 'EUR' },
    recommendationCapIsDefault: true,
    openingHours: { 1: { open: 420, close: 1020 }, 6: { open: 480, close: 720 }, 7: null },
    hourlyBufferMinutes: 30,
    hourlyMinMinutes: 60,
    publicPhone: '+421 911 503 696',
    publicEmail: 'greenstar@greenstar.sk',
    updatedAt: new Date('2026-12-10T10:00:00Z'),
    ...overrides,
  } as TenantSettings
}

describe('normalisePublicContact (D-59, #301)', () => {
  it('keeps a phone as typed, with spaces collapsed, and trims the e-mail', () => {
    expect(
      normalisePublicContact({ phone: ' +421  911 503   696 ', email: ' greenstar@greenstar.sk ' }),
    ).toEqual({ phone: '+421 911 503 696', email: 'greenstar@greenstar.sk' })
  })

  it('clears a blank value instead of storing an empty string', () => {
    expect(normalisePublicContact({ phone: '   ', email: '' })).toEqual({
      phone: null,
      email: null,
    })
    expect(normalisePublicContact({ phone: null, email: null })).toEqual({
      phone: null,
      email: null,
    })
  })

  it.each(['0911-503-696', 'call me', '+42', '+421 911 503 696 123 456 789'])(
    'refuses the phone %s',
    (phone) => {
      expect(() => normalisePublicContact({ phone, email: null })).toThrow(
        InvalidPublicContactError,
      )
    },
  )

  it.each(['greenstar', 'a@b', 'a b@c.sk', `${'x'.repeat(250)}@a.sk`])(
    'refuses the e-mail %s',
    (email) => {
      expect(() => normalisePublicContact({ phone: null, email })).toThrow(
        InvalidPublicContactError,
      )
    },
  )
})

describe('shopInfoOf (D-59, #301, #302, #303)', () => {
  it('exposes the public fields only — no fee, cap, buffer, discount or attribution', () => {
    const info = shopInfoOf(settings(), { mapConfigured: true })

    expect(Object.keys(info).sort()).toEqual(
      ['address', 'email', 'mapAvailable', 'mapLink', 'openingHours', 'phone', 'phoneHref'].sort(),
    )
  })

  it('gives the opening hours as "HH:MM" per weekday, a missing day as closed', () => {
    expect(openingHoursClockOf(settings().openingHours)).toEqual({
      1: { open: '07:00', close: '17:00' },
      2: null,
      3: null,
      4: null,
      5: null,
      6: { open: '08:00', close: '12:00' },
      7: null,
    })
    expect(openingHoursClockOf(null)).toBeNull()
  })

  it('derives a dialable tel: link from the phone as shown', () => {
    const info = shopInfoOf(settings(), { mapConfigured: false })
    expect(info.phone).toBe('+421 911 503 696')
    expect(info.phoneHref).toBe('tel:+421911503696')
    expect(
      shopInfoOf(settings({ publicPhone: null }), { mapConfigured: false }).phoneHref,
    ).toBeNull()
  })

  it('offers the static map only with a key and a known position (#302)', () => {
    expect(shopInfoOf(settings(), { mapConfigured: true }).mapAvailable).toBe(true)
    expect(shopInfoOf(settings(), { mapConfigured: false }).mapAvailable).toBe(false)
    expect(
      shopInfoOf(settings({ deliveryOriginPosition: null }), { mapConfigured: true }).mapAvailable,
    ).toBe(false)
  })
})

describe('mapyLinkOf (#302)', () => {
  it('points a marker at the shop when its position is known', () => {
    const url = new URL(mapyLinkOf({ lon: 18.15, lat: 48.59 }, 'Májová 103')!)
    expect(url.origin + url.pathname).toBe('https://mapy.com/fnc/v1/showmap')
    expect(url.searchParams.get('center')).toBe('18.15,48.59')
    expect(url.searchParams.get('marker')).toBe('true')
  })

  it('searches for the address when the position is unknown, and gives nothing without either', () => {
    const url = new URL(mapyLinkOf(null, 'Májová 103, 956 21 Jacovce')!)
    expect(url.pathname).toBe('/fnc/v1/search')
    expect(url.searchParams.get('query')).toBe('Májová 103, 956 21 Jacovce')
    expect(mapyLinkOf(null, null)).toBeNull()
  })
})
