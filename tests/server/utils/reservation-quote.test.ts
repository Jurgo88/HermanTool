import { describe, expect, it } from 'vitest'
import { createMonetaryAmount, type TenantId } from '../../../server/contexts/_shared'
import { InvalidRentalPeriodError } from '../../../server/contexts/availability-reservation'
import { AssetTypeNotFoundError, type AssetType } from '../../../server/contexts/catalog'
import { quoteReservationLines } from '../../../server/utils/reservation-quote'

const tenantId = '11111111-1111-1111-1111-111111111111' as TenantId

function assetType(id: number, dayRate: number, deposit: number): AssetType {
  return {
    id,
    tenantId,
    name: `AssetType ${id}`,
    description: '',
    dayRate: createMonetaryAmount(dayRate),
    depositAmount: createMonetaryAmount(deposit),
    hourlyRate: null,
    published: true,
    createdByOperatorId: null,
    updatedByOperatorId: null,
    updatedAt: new Date(),
  }
}

const catalog = new Map([
  [1, assetType(1, 1500, 7500)],
  [2, assetType(2, 500, 2500)],
])
const lookup = async (id: number) => catalog.get(id) ?? null

describe('quoteReservationLines (FR-09, D-07, #164)', () => {
  it('charges rate × days × units and holds the deposit per unit, not per day', async () => {
    const quote = await quoteReservationLines(
      [
        { assetTypeId: 1, period: { startDay: '2026-10-05', endDay: '2026-10-07' }, quantity: 2 },
        { assetTypeId: 2, period: { startDay: '2026-10-05', endDay: '2026-10-05' }, quantity: 1 },
      ],
      lookup,
    )

    expect(quote.lines.map((line) => line.days)).toEqual([3, 1])
    expect(quote.lines[0]?.rentalFee).toEqual(createMonetaryAmount(1500 * 3 * 2))
    expect(quote.lines[0]?.deposit).toEqual(createMonetaryAmount(7500 * 2))
    expect(quote.rentalFeeTotal).toEqual(createMonetaryAmount(9000 + 500))
    expect(quote.depositTotal).toEqual(createMonetaryAmount(15000 + 2500))
  })

  it('matches the per-Reservation sum the payment path charges', async () => {
    const period = { startDay: '2026-10-05', endDay: '2026-10-08' }
    const asOneLine = await quoteReservationLines([{ assetTypeId: 1, period, quantity: 3 }], lookup)
    const perUnit = await quoteReservationLines(
      [1, 2, 3].map(() => ({ assetTypeId: 1, period, quantity: 1 })),
      lookup,
    )

    expect(asOneLine.rentalFeeTotal).toEqual(perUnit.rentalFeeTotal)
    expect(asOneLine.depositTotal).toEqual(perUnit.depositTotal)
  })

  it('refuses an unknown AssetType and an inverted RentalPeriod', async () => {
    await expect(
      quoteReservationLines(
        [
          {
            assetTypeId: 99,
            period: { startDay: '2026-10-05', endDay: '2026-10-05' },
            quantity: 1,
          },
        ],
        lookup,
      ),
    ).rejects.toThrow(AssetTypeNotFoundError)
    await expect(
      quoteReservationLines(
        [{ assetTypeId: 1, period: { startDay: '2026-10-07', endDay: '2026-10-05' }, quantity: 1 }],
        lookup,
      ),
    ).rejects.toThrow(InvalidRentalPeriodError)
  })
})

describe('quoteReservationLines with today (S-03, a stored draft can outlive its days)', () => {
  it('marks a line whose first day is before today, and only then', async () => {
    const quote = await quoteReservationLines(
      [
        { assetTypeId: 1, period: { startDay: '2026-10-09', endDay: '2026-10-12' }, quantity: 1 },
        { assetTypeId: 1, period: { startDay: '2026-10-10', endDay: '2026-10-12' }, quantity: 1 },
      ],
      lookup,
      { today: '2026-10-10' },
    )
    expect(quote.lines.map((line) => line.startsInPast)).toEqual([true, false])
  })

  it('says nothing about the past when no today is given (the payment path)', async () => {
    const quote = await quoteReservationLines(
      [{ assetTypeId: 1, period: { startDay: '2020-01-01', endDay: '2020-01-02' }, quantity: 1 }],
      lookup,
    )
    expect(quote.lines[0]).not.toHaveProperty('startsInPast')
  })
})

describe('online-payment discount in the quote (D-65)', () => {
  const lines = [
    { assetTypeId: 1, period: { startDay: '2026-10-05', endDay: '2026-10-06' }, quantity: 1 },
  ]

  it('discounts the rental fee paid online and never the deposit', async () => {
    const quote = await quoteReservationLines(lines, lookup, { onlineDiscountBasisPoints: 1000 })
    expect(quote.rentalFeeTotal).toEqual(createMonetaryAmount(3000))
    expect(quote.onlineRentalFeeTotal).toEqual(createMonetaryAmount(2700))
    expect(quote.onlineDiscount).toEqual(createMonetaryAmount(300))
    expect(quote.depositTotal).toEqual(createMonetaryAmount(7500))
  })

  it('charges the same online and on site while no discount is set', async () => {
    const quote = await quoteReservationLines(lines, lookup)
    expect(quote.onlineRentalFeeTotal).toEqual(quote.rentalFeeTotal)
    expect(quote.onlineDiscount).toEqual(createMonetaryAmount(0))
  })
})

describe('quoteReservationLines — hourly lines (D-67, #287)', () => {
  const hourlyCatalog = new Map([
    [1, { ...assetType(1, 2000, 10000), hourlyRate: createMonetaryAmount(600) }],
    [2, { ...assetType(2, 2000, 10000), hourlyRate: null }],
  ])
  const hourlyLookup = async (id: number) => hourlyCatalog.get(id) ?? null
  const period = (startMinute: number, endMinute: number) => ({
    startDay: '2026-12-14',
    endDay: '2026-12-14',
    startMinute,
    endMinute,
  })

  it('charges every started hour at the hourly rate, per unit; the deposit is the day deposit', async () => {
    // 9:00–11:30 is 2.5 h, so 3 started hours.
    const quote = await quoteReservationLines(
      [{ assetTypeId: 1, period: period(540, 690), quantity: 2 }],
      hourlyLookup,
    )
    expect(quote.lines[0]).toMatchObject({ hours: 3, cappedAtDayRate: false, days: 1 })
    expect(quote.rentalFeeTotal).toEqual(createMonetaryAmount(600 * 3 * 2))
    expect(quote.depositTotal).toEqual(createMonetaryAmount(10000 * 2))
  })

  it('charges the day rate when the hours would cost more', async () => {
    // 8:00–13:00 is 5 h × 6 € = 30 € > 20 € day rate.
    const quote = await quoteReservationLines(
      [{ assetTypeId: 1, period: period(480, 780), quantity: 1 }],
      hourlyLookup,
    )
    expect(quote.lines[0]).toMatchObject({ hours: 5, cappedAtDayRate: true })
    expect(quote.rentalFeeTotal).toEqual(createMonetaryAmount(2000))
  })

  it('refuses an hourly line for an AssetType without an hourly rate', async () => {
    await expect(
      quoteReservationLines(
        [{ assetTypeId: 2, period: period(540, 660), quantity: 1 }],
        hourlyLookup,
      ),
    ).rejects.toMatchObject({ name: 'IntraDayPeriodNotBookableError', reason: 'not_offered' })
  })
})
