// D-67, D-77 (#289): the late-return surcharge of an hourly Reservation.
import { beforeEach, describe, expect, it } from 'vitest'
import type { TenantId } from '../../../../server/contexts/_shared'
import { parseTenantLocalDateTime } from '../../../../server/contexts/availability-reservation'
import {
  LateReturnSurchargeAlreadyAttestedError,
  LateReturnSurchargeCorrectionError,
  LateReturnSurchargeNotDueError,
  LateReturnSurchargeNotSettledError,
  assertLateReturnSurchargeSettled,
  attestLateReturnSurcharge,
  currentLateReturnSurchargePayment,
  lateReturnOf,
  type LateReturnSurchargePayment,
  type LateReturnSurchargeRepository,
} from '../../../../server/contexts/handover-possession/late-return'

const tenantA = '11111111-1111-1111-1111-111111111111' as TenantId
const tenantB = '22222222-2222-2222-2222-222222222222' as TenantId
const operatorId = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'
const DAY = '2026-12-14'
const h = (hours: number, minutes = 0) => hours * 60 + minutes
const at = (local: string) => parseTenantLocalDateTime(local)
const dayRate = { amount: 3000, currency: 'EUR' as const }
const hourlyRate = { amount: 500, currency: 'EUR' as const }
const nineToEleven = { startDay: DAY, endDay: DAY, startMinute: h(9), endMinute: h(11) }

describe('lateReturnOf (D-67, D-77)', () => {
  it('is not late within the 10-minute tolerance', () => {
    for (const t of ['10:30', '11:00', '11:10']) {
      expect(
        lateReturnOf({ period: nineToEleven, returnedAt: at(`${DAY}T${t}`), dayRate, hourlyRate }),
      ).toBeNull()
    }
  })

  it('charges every started hour from the reserved end once past the tolerance', () => {
    expect(
      lateReturnOf({ period: nineToEleven, returnedAt: at(`${DAY}T11:15`), dayRate, hourlyRate }),
    ).toEqual({ lateMinutes: 15, startedHours: 1, amount: hourlyRate, capped: false })
    expect(
      lateReturnOf({ period: nineToEleven, returnedAt: at(`${DAY}T13:05`), dayRate, hourlyRate }),
    ).toMatchObject({
      lateMinutes: 125,
      startedHours: 3,
      amount: { amount: 1500, currency: 'EUR' },
    })
  })

  it('caps the surcharge at the day rate per started late day', () => {
    const sameDay = lateReturnOf({
      period: nineToEleven,
      returnedAt: at(`${DAY}T19:00`),
      dayRate,
      hourlyRate,
    })
    expect(sameDay).toMatchObject({ startedHours: 8, amount: dayRate, capped: true })
    const nextDay = lateReturnOf({
      period: nineToEleven,
      returnedAt: at('2026-12-15T12:00'),
      dayRate,
      hourlyRate,
    })
    expect(nextDay).toMatchObject({ amount: { amount: 6000, currency: 'EUR' }, capped: true })
  })

  it('charges the day-rate cap when the hourly rate was removed since', () => {
    expect(
      lateReturnOf({
        period: nineToEleven,
        returnedAt: at(`${DAY}T11:30`),
        dayRate,
        hourlyRate: null,
      }),
    ).toMatchObject({ amount: dayRate, capped: true })
  })

  it('reads an end of 24:00 as the next midnight', () => {
    const lateEvening = { startDay: DAY, endDay: DAY, startMinute: h(22), endMinute: h(24) }
    expect(
      lateReturnOf({
        period: lateEvening,
        returnedAt: at('2026-12-15T00:05'),
        dayRate,
        hourlyRate,
      }),
    ).toBeNull()
    expect(
      lateReturnOf({
        period: lateEvening,
        returnedAt: at('2026-12-15T00:20'),
        dayRate,
        hourlyRate,
      }),
    ).toMatchObject({ lateMinutes: 20, startedHours: 1 })
  })

  it('carries no surcharge for a day Reservation (D-17 stands)', () => {
    expect(
      lateReturnOf({
        period: { startDay: DAY, endDay: DAY },
        returnedAt: at('2026-12-16T09:00'),
        dayRate,
        hourlyRate,
      }),
    ).toBeNull()
  })
})

function fakeRepo(): LateReturnSurchargeRepository {
  const rows: LateReturnSurchargePayment[] = []
  let nextId = 1
  return {
    async insertLateReturnSurchargePayment(tenantId, params) {
      const row = { id: nextId++, tenantId, attestedAt: new Date(), ...params }
      rows.push(row)
      return { ...row }
    },
    async listLateReturnSurchargePayments(tenantId, rentalAgreementId) {
      return rows
        .filter((r) => r.tenantId === tenantId && r.rentalAgreementId === rentalAgreementId)
        .map((r) => ({ ...r }))
    },
  }
}

describe('attestLateReturnSurcharge and the Settlement guard (D-77, FR-33, FR-34)', () => {
  const due = { lateMinutes: 15, startedHours: 1, amount: hourlyRate, capped: false }
  let repo: LateReturnSurchargeRepository
  beforeEach(() => {
    repo = fakeRepo()
  })

  it('refuses Settlement until the surcharge is attested, then allows it', async () => {
    const params = { tenantId: tenantA, rentalAgreementId: 5, due }
    await expect(assertLateReturnSurchargeSettled(repo, params)).rejects.toThrow(
      LateReturnSurchargeNotSettledError,
    )
    const attested = await attestLateReturnSurcharge(repo, {
      ...params,
      method: 'cash',
      operatorId,
    })
    expect(attested).toMatchObject({ amount: hourlyRate, method: 'cash', operatorId })
    await expect(assertLateReturnSurchargeSettled(repo, params)).resolves.toBeUndefined()
  })

  it('does not block Settlement when nothing is due', async () => {
    await expect(
      assertLateReturnSurchargeSettled(repo, {
        tenantId: tenantA,
        rentalAgreementId: 5,
        due: null,
      }),
    ).resolves.toBeUndefined()
  })

  it('refuses an attestation when nothing is due', async () => {
    await expect(
      attestLateReturnSurcharge(repo, {
        tenantId: tenantA,
        rentalAgreementId: 5,
        due: null,
        method: 'cash',
        operatorId,
      }),
    ).rejects.toThrow(LateReturnSurchargeNotDueError)
  })

  it('refuses a second attestation; a correction supersedes with a reason (P1, D-10)', async () => {
    const base = { tenantId: tenantA, rentalAgreementId: 5, due, operatorId }
    const first = await attestLateReturnSurcharge(repo, { ...base, method: 'cash' })
    await expect(attestLateReturnSurcharge(repo, { ...base, method: 'qr' })).rejects.toThrow(
      LateReturnSurchargeAlreadyAttestedError,
    )
    await expect(
      attestLateReturnSurcharge(repo, {
        ...base,
        method: 'qr',
        correction: { supersedesId: first.id, reason: '  ' },
      }),
    ).rejects.toThrow(LateReturnSurchargeCorrectionError)
    const fixed = await attestLateReturnSurcharge(repo, {
      ...base,
      method: 'qr',
      correction: { supersedesId: first.id, reason: 'zlá metóda' },
    })
    const all = await repo.listLateReturnSurchargePayments(tenantA, 5)
    expect(currentLateReturnSurchargePayment(all)?.id).toBe(fixed.id)
  })

  it('scopes attestations by Tenant (FR-33)', async () => {
    await attestLateReturnSurcharge(repo, {
      tenantId: tenantA,
      rentalAgreementId: 5,
      due,
      method: 'cash',
      operatorId,
    })
    await expect(
      assertLateReturnSurchargeSettled(repo, { tenantId: tenantB, rentalAgreementId: 5, due }),
    ).rejects.toThrow(LateReturnSurchargeNotSettledError)
  })
})
