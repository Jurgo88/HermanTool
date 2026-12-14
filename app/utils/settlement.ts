// S-12 (FR-21, FR-20; #341): what the Settlement form shows while the
// Operator types the amount handed back. Display only — completeSettlement
// decides: it refuses more than was taken, and a deduction without a reason
// or without paired ConditionReports. Pure, so what is shown and sent is
// testable without mounting the counter.
import type { MonetaryAmountView } from '~/utils/format'

export interface SettlementPreview {
  // null while the field does not hold a valid amount.
  returned: MonetaryAmountView | null
  // null when nothing is withheld.
  deduction: MonetaryAmountView | null
  exceedsDeposit: boolean
}

// "50", "42.5", "42,50" → minor units; anything else (empty, negative,
// more than two decimals) → null. A number input may hand over a number.
export function euroInputToMinor(input: string | number): number | null {
  const normalised = String(input).trim().replace(',', '.')
  if (!/^\d+(\.\d{1,2})?$/.test(normalised)) return null
  return Math.round(Number(normalised) * 100)
}

// The deposit as the field's starting value: the full amount back.
export function minorToEuroInput(amount: number): string {
  return (amount / 100).toFixed(2)
}

export function settlementPreview(
  depositTaken: MonetaryAmountView,
  returnedInput: string | number,
): SettlementPreview {
  const minor = euroInputToMinor(returnedInput)
  if (minor === null) return { returned: null, deduction: null, exceedsDeposit: false }
  const returned = { amount: minor, currency: depositTaken.currency }
  if (minor > depositTaken.amount) return { returned, deduction: null, exceedsDeposit: true }
  const withheld = depositTaken.amount - minor
  return {
    returned,
    deduction: withheld > 0 ? { amount: withheld, currency: depositTaken.currency } : null,
    exceedsDeposit: false,
  }
}
