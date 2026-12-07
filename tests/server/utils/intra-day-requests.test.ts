// D-67, D-76 (#287): the checks the quote and the checkout share for an
// hourly line.
import { describe, expect, it } from 'vitest'
import { createMonetaryAmount } from '../../../server/contexts/_shared'
import { assertIntraDayLinesBookable } from '../../../server/utils/intra-day-requests'
import { intraDayPolicyOf, type TenantSettings } from '../../../server/utils/tenant-settings'

const settings: TenantSettings = {
  onlinePaymentDiscountBasisPoints: null,
  deliveryFlatFee: null,
  deliveryPerKmRate: null,
  deliveryOriginAddress: null,
  deliveryOriginPosition: null,
  deliveryMaxDistanceKm: null,
  recommendationMonthlyCap: createMonetaryAmount(1000),
  recommendationCapIsDefault: true,
  openingHours: { 1: { open: 420, close: 1020 }, 6: { open: 480, close: 720 }, 7: null },
  hourlyBufferMinutes: 30,
  hourlyMinMinutes: 60,
  updatedAt: null,
}
// Monday 7 Dec 2026, 10:00 in Bratislava (09:00 UTC).
const now = new Date('2026-12-07T09:00:00Z')
const monday = (startMinute: number, endMinute: number) => ({
  startDay: '2026-12-14',
  endDay: '2026-12-14',
  startMinute,
  endMinute,
})
const reasonOf = (fn: () => unknown) => {
  try {
    fn()
    return null
  } catch (err) {
    return (err as { reason?: string }).reason ?? String(err)
  }
}

describe('assertIntraDayLinesBookable (D-67, D-76)', () => {
  it('returns no policy when no line is hourly, and the policy when one is', () => {
    expect(
      assertIntraDayLinesBookable({
        periods: [{ startDay: '2026-12-14', endDay: '2026-12-15' }],
        settings,
        deliveryLegs: 2,
        paymentMethod: 'online',
        now,
      }),
    ).toBeNull()
    expect(
      assertIntraDayLinesBookable({
        periods: [monday(540, 660)],
        settings,
        deliveryLegs: 0,
        paymentMethod: 'on_site',
        now,
      }),
    ).toEqual(intraDayPolicyOf(settings))
  })

  it('refuses hourly lines without settings, with Delivery, paid online, or outside the rules', () => {
    const check = (over: Partial<Parameters<typeof assertIntraDayLinesBookable>[0]>) =>
      reasonOf(() =>
        assertIntraDayLinesBookable({
          periods: [monday(540, 660)],
          settings,
          deliveryLegs: 0,
          now,
          ...over,
        }),
      )
    expect(check({ settings: { ...settings, openingHours: null } })).toBe('not_offered')
    expect(check({ deliveryLegs: 2 })).toBe('delivery_not_offered')
    expect(check({ paymentMethod: 'online' })).toBe('online_payment_not_offered')
    expect(check({ periods: [monday(540, 570)] })).toBe('too_short')
    expect(check({ periods: [monday(960, 1080)] })).toBe('outside_opening_hours')
    expect(
      check({
        periods: [
          { startDay: '2026-12-07', endDay: '2026-12-07', startMinute: 540, endMinute: 660 },
        ],
      }),
    ).toBe('in_past')
  })
})
