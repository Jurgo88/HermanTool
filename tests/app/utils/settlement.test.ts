// S-12 (FR-21, FR-20, D-21; #341): the Settlement form's preview of what is
// handed back and what is withheld.
import { describe, expect, it } from 'vitest'
import {
  euroInputToMinor,
  minorToEuroInput,
  settlementPreview,
} from '../../../app/utils/settlement'

const deposit = { amount: 5000, currency: 'EUR' }

describe('euroInputToMinor', () => {
  it('reads whole euros, a decimal point and a decimal comma', () => {
    expect(euroInputToMinor('50')).toBe(5000)
    expect(euroInputToMinor('42.5')).toBe(4250)
    expect(euroInputToMinor('42,50')).toBe(4250)
    expect(euroInputToMinor(' 0 ')).toBe(0)
    expect(euroInputToMinor(19.99)).toBe(1999)
  })

  it('refuses what is not an amount', () => {
    expect(euroInputToMinor('')).toBeNull()
    expect(euroInputToMinor('-5')).toBeNull()
    expect(euroInputToMinor('1.234')).toBeNull()
    expect(euroInputToMinor('abc')).toBeNull()
  })
})

describe('minorToEuroInput', () => {
  it('starts the field at the full deposit', () => {
    expect(minorToEuroInput(5000)).toBe('50.00')
    expect(minorToEuroInput(4250)).toBe('42.50')
  })
})

describe('settlementPreview', () => {
  it('shows no deduction when the full deposit goes back', () => {
    expect(settlementPreview(deposit, '50.00')).toEqual({
      returned: { amount: 5000, currency: 'EUR' },
      deduction: null,
      exceedsDeposit: false,
    })
  })

  it('shows the deduction, in the deposit currency, when less goes back', () => {
    expect(settlementPreview(deposit, '35')).toEqual({
      returned: { amount: 3500, currency: 'EUR' },
      deduction: { amount: 1500, currency: 'EUR' },
      exceedsDeposit: false,
    })
    expect(settlementPreview(deposit, '0').deduction).toEqual({ amount: 5000, currency: 'EUR' })
  })

  it('flags an amount above the deposit taken', () => {
    expect(settlementPreview(deposit, '50.01')).toEqual({
      returned: { amount: 5001, currency: 'EUR' },
      deduction: null,
      exceedsDeposit: true,
    })
  })

  it('shows nothing for an empty or invalid field', () => {
    expect(settlementPreview(deposit, '')).toEqual({
      returned: null,
      deduction: null,
      exceedsDeposit: false,
    })
  })
})
