// D-59 (#301, #302, #303): what a Visitor may see of the Tenant settings,
// and the rule for the public phone and e-mail.
import { describe, expect, it } from 'vitest'
import {
  InvalidPublicContactError,
  googleMapsEmbedOf,
  googleMapsLinkOf,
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
    const info = shopInfoOf(settings())

    expect(Object.keys(info).sort()).toEqual(
      ['address', 'email', 'mapEmbedUrl', 'mapLink', 'openingHours', 'phone', 'phoneHref'].sort(),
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
    const info = shopInfoOf(settings())
    expect(info.phone).toBe('+421 911 503 696')
    expect(info.phoneHref).toBe('tel:+421911503696')
    expect(shopInfoOf(settings({ publicPhone: null })).phoneHref).toBeNull()
  })

  it('offers the Google map from the position, else the address, else nothing (D-97)', () => {
    expect(shopInfoOf(settings()).mapEmbedUrl).not.toBeNull()
    expect(shopInfoOf(settings({ deliveryOriginPosition: null })).mapEmbedUrl).toContain('Jacovce')
    expect(
      shopInfoOf(settings({ deliveryOriginPosition: null, deliveryOriginAddress: null }))
        .mapEmbedUrl,
    ).toBeNull()
  })
})

describe('googleMapsLinkOf / googleMapsEmbedOf (D-97, #383)', () => {
  it('points at the shop by its position (lat,lon) when known', () => {
    const link = new URL(googleMapsLinkOf({ lon: 18.15, lat: 48.59 }, 'Májová 103')!)
    expect(link.origin + link.pathname).toBe('https://www.google.com/maps/search/')
    expect(link.searchParams.get('api')).toBe('1')
    expect(link.searchParams.get('query')).toBe('48.59,18.15')

    const embed = new URL(googleMapsEmbedOf({ lon: 18.15, lat: 48.59 }, 'Májová 103')!)
    expect(embed.origin + embed.pathname).toBe('https://www.google.com/maps')
    expect(embed.searchParams.get('q')).toBe('48.59,18.15')
    expect(embed.searchParams.get('output')).toBe('embed')
  })

  it('falls back to the address, and gives nothing without either', () => {
    const link = new URL(googleMapsLinkOf(null, 'Májová 103, 956 21 Jacovce')!)
    expect(link.searchParams.get('query')).toBe('Májová 103, 956 21 Jacovce')
    expect(googleMapsLinkOf(null, null)).toBeNull()
    expect(googleMapsEmbedOf(null, null)).toBeNull()
  })
})
