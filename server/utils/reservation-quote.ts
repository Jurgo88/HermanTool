// The one place a rental fee and a deposit total are computed (FR-09,
// D-07, D-21; issue #164). The S-03 quote and the Stripe amount both go
// through quoteReservationLines, so the page can never show a different
// fee from the one charged. Composes Availability & Reservation's day
// arithmetic, Catalog's rates and Payments' fee sum at the utility layer
// (D-02: none of those contexts imports another for this).
import {
  IntraDayPeriodNotBookableError,
  intraDayLengthInMinutes,
  isIntraDay,
  rentalPeriodLengthInDays,
  validateRentalPeriod,
  type RentalPeriod,
} from '../contexts/availability-reservation'
import { createMonetaryAmount, type MonetaryAmount } from '../contexts/_shared'
import { AssetTypeNotFoundError, type AssetType } from '../contexts/catalog'
import { applyOnlinePaymentDiscount, computeRentalFeeAmount } from '../contexts/payments'

export interface QuoteLine {
  assetTypeId: number
  period: RentalPeriod
  quantity: number
}

export interface QuotedLine extends QuoteLine {
  days: number
  // D-67: the started hours of an intra-day line; absent for a day line.
  hours?: number
  // D-67: true when the hours would cost more than a day and the day rate
  // is charged instead.
  cappedAtDayRate?: boolean
  // Set only when the caller passes `today`: a draft kept in the browser
  // can outlive its first day, and the page may not compare dates (D-51).
  startsInPast?: boolean
  rentalFee: MonetaryAmount
  deposit: MonetaryAmount
}

export interface ReservationQuote {
  lines: QuotedLine[]
  // The rental fee paid on site, undiscounted (D-65).
  rentalFeeTotal: MonetaryAmount
  // The rental fee paid online: rentalFeeTotal less the Tenant's discount
  // for paying online, when one is set (D-65, OQ #31). Equal to
  // rentalFeeTotal when none is. The deposit is never discounted.
  onlineRentalFeeTotal: MonetaryAmount
  onlineDiscount: MonetaryAmount
  depositTotal: MonetaryAmount
}

// `lookupAssetType` decides visibility: the public quote only sees
// published AssetTypes, the payment path sees whatever was reserved.
export async function quoteReservationLines(
  lines: QuoteLine[],
  lookupAssetType: (assetTypeId: number) => Promise<AssetType | null>,
  options: { today?: string; onlineDiscountBasisPoints?: number | null } = {},
): Promise<ReservationQuote> {
  const quoted: QuotedLine[] = []
  const feeInputs: { dayRate: MonetaryAmount; days: number }[] = []
  for (const line of lines) {
    validateRentalPeriod(line.period)
    const assetType = await lookupAssetType(line.assetTypeId)
    if (!assetType) throw new AssetTypeNotFoundError(line.assetTypeId)
    const days = rentalPeriodLengthInDays(line.period)
    // A unit-day is the unit of charge (RentalDay); quantity units of the
    // same AssetType and period are quantity × days of it. D-67: an
    // intra-day line charges each started hour at the hourly rate, capped
    // at the day rate, per unit.
    const intraDay = isIntraDay(line.period) ? intraDayFee(assetType, line.period) : null
    const feeInput = intraDay
      ? { dayRate: intraDay.unitFee, days: line.quantity }
      : { dayRate: assetType.dayRate, days: days * line.quantity }
    feeInputs.push(feeInput)
    quoted.push({
      ...line,
      days,
      ...(intraDay ? { hours: intraDay.hours, cappedAtDayRate: intraDay.capped } : {}),
      ...(options.today ? { startsInPast: line.period.startDay < options.today } : {}),
      rentalFee: computeRentalFeeAmount([feeInput]),
      deposit: createMonetaryAmount(
        assetType.depositAmount.amount * line.quantity,
        assetType.depositAmount.currency,
      ),
    })
  }

  const rentalFeeTotal = computeRentalFeeAmount(feeInputs)
  const online = applyOnlinePaymentDiscount(
    rentalFeeTotal,
    options.onlineDiscountBasisPoints ?? null,
  )
  return {
    lines: quoted,
    rentalFeeTotal,
    onlineRentalFeeTotal: online.rentalFee,
    onlineDiscount: online.discount,
    depositTotal: sumAmounts(quoted.map((line) => line.deposit)),
  }
}

// D-67: started hours × hourly rate, never more than the day rate. An
// AssetType without an hourly rate is not offered by the hour.
function intraDayFee(
  assetType: AssetType,
  period: RentalPeriod,
): { hours: number; unitFee: MonetaryAmount; capped: boolean } {
  const rate = assetType.hourlyRate
  if (!rate) throw new IntraDayPeriodNotBookableError('not_offered')
  if (rate.currency !== assetType.dayRate.currency) {
    throw new Error('The hourly and day rates differ in currency (D-21).')
  }
  const hours = Math.ceil(intraDayLengthInMinutes(period) / 60)
  const byHour = rate.amount * hours
  const capped = byHour > assetType.dayRate.amount
  return {
    hours,
    unitFee: createMonetaryAmount(capped ? assetType.dayRate.amount : byHour, rate.currency),
    capped,
  }
}

// D-21: amounts are summed only within one currency.
function sumAmounts(amounts: MonetaryAmount[]): MonetaryAmount {
  const currency = amounts[0]?.currency ?? 'EUR'
  if (amounts.some((amount) => amount.currency !== currency)) {
    throw new Error('Mixed currencies in one ReservationGroup deposit total.')
  }
  return createMonetaryAmount(
    amounts.reduce((sum, amount) => sum + amount.amount, 0),
    currency,
  )
}
