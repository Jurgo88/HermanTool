// The late return of an hourly Reservation (D-67, D-77; issue #289).
//
// Lateness is DERIVED, never stored (P1, FR-28): the RentalAgreement's
// handoverInAt against the Reservation's reserved end. A return is late
// once the 10-minute tolerance has passed (D-67); then every started hour
// after the reserved end is charged at the AssetType's hourly rate, at most
// the day rate for each started late day (D-77, owner, 7 Dec 2026). Day
// rentals carry no surcharge here: they may come back any time on their
// last day (D-67), and their Overdue stays D-17's.
//
// The surcharge is taken at the counter and attested like an OnSitePayment
// (D-65): the platform moves no money. It is never taken from the deposit
// (FR-20: deductions are for damage, with paired ConditionReports).
// Settlement is refused until it is attested (D-77).
//
// The rates are handed in by the composition root: this context never
// imports Catalog (./index.ts).
import type postgres from 'postgres'
import type { MonetaryAmount, TenantId } from '../_shared'
import { createMonetaryAmount } from '../_shared'
import {
  addRentalDays,
  formatClockMinute,
  isIntraDay,
  parseTenantLocalDateTime,
  startedDaysOfMinutes,
  wholeMinutesBetween,
  type RentalPeriod,
} from '../availability-reservation'
import type { OnSitePaymentMethod } from './on-site-payment'
import { HandoverPossessionError } from './types'

// D-67: a return up to 10 minutes after the reserved end is not late.
export const LATE_RETURN_TOLERANCE_MINUTES = 10

export interface LateReturn {
  // Whole minutes after the reserved end.
  lateMinutes: number
  // Every started hour after the reserved end (D-67).
  startedHours: number
  amount: MonetaryAmount
  // D-77: true when the day-rate cap, not the hours, set the amount.
  capped: boolean
}

// The instant an intra-day RentalPeriod ends, in the Tenant's zone.
export function intraDayEndInstant(period: RentalPeriod): Date | null {
  if (!isIntraDay(period)) return null
  // 24:00 is the next day's 00:00.
  if (formatClockMinute(period.endMinute) === '24:00') {
    return parseTenantLocalDateTime(`${addRentalDays(period.endDay, 1)}T00:00`)
  }
  return parseTenantLocalDateTime(`${period.endDay}T${formatClockMinute(period.endMinute)}`)
}

// D-67, D-77: the surcharge for an hourly Reservation handed back at
// `returnedAt`, or null when it was not late (or is a day Reservation).
// Without an hourly rate (removed since), each started late day costs the
// day rate — the cap — rather than nothing.
export function lateReturnOf(params: {
  period: RentalPeriod
  returnedAt: Date
  dayRate: MonetaryAmount
  hourlyRate: MonetaryAmount | null
}): LateReturn | null {
  const end = intraDayEndInstant(params.period)
  if (!end) return null
  const lateMinutes = wholeMinutesBetween(end, params.returnedAt)
  if (lateMinutes <= LATE_RETURN_TOLERANCE_MINUTES) return null
  const startedHours = Math.ceil(lateMinutes / 60)
  const startedDays = startedDaysOfMinutes(lateMinutes)
  const cap = params.dayRate.amount * startedDays
  const byHour = params.hourlyRate
    ? params.hourlyRate.amount * startedHours
    : Number.POSITIVE_INFINITY
  if (params.hourlyRate && params.hourlyRate.currency !== params.dayRate.currency) {
    throw new Error('The hourly and day rates differ in currency (D-21).')
  }
  const capped = byHour > cap
  return {
    lateMinutes,
    startedHours,
    amount: createMonetaryAmount(capped ? cap : byHour, params.dayRate.currency),
    capped,
  }
}

// D-77: Settlement refused — a late-return surcharge is due and not attested.
export class LateReturnSurchargeNotSettledError extends HandoverPossessionError {
  constructor(rentalAgreementId: number) {
    super(
      `RentalAgreement ${rentalAgreementId} has a late-return surcharge that is not attested (D-77).`,
    )
  }
}

export class LateReturnSurchargeNotDueError extends HandoverPossessionError {
  constructor(rentalAgreementId: number) {
    super(
      `RentalAgreement ${rentalAgreementId} was not returned late; there is no surcharge to attest.`,
    )
  }
}

export class LateReturnSurchargeAlreadyAttestedError extends HandoverPossessionError {
  constructor(rentalAgreementId: number) {
    super(
      `RentalAgreement ${rentalAgreementId}'s surcharge is already attested; correct it with a new attestation that supersedes it.`,
    )
  }
}

export class LateReturnSurchargeCorrectionError extends HandoverPossessionError {
  constructor(detail: string) {
    super(`Late-return surcharge correction refused: ${detail}.`)
  }
}

export interface LateReturnSurchargePayment {
  id: number
  tenantId: TenantId
  rentalAgreementId: number
  amount: MonetaryAmount
  method: OnSitePaymentMethod
  operatorId: string
  attestedAt: Date
  supersedesId: number | null
  correctionReason: string | null
}

export interface LateReturnSurchargeRepository {
  insertLateReturnSurchargePayment(
    tenantId: TenantId,
    params: Omit<LateReturnSurchargePayment, 'id' | 'tenantId' | 'attestedAt'>,
  ): Promise<LateReturnSurchargePayment>
  listLateReturnSurchargePayments(
    tenantId: TenantId,
    rentalAgreementId: number,
  ): Promise<LateReturnSurchargePayment[]>
}

// The attestation in force: the one no later attestation supersedes.
export function currentLateReturnSurchargePayment(
  payments: LateReturnSurchargePayment[],
): LateReturnSurchargePayment | null {
  const superseded = new Set(
    payments.map((p) => p.supersedesId).filter((id): id is number => id !== null),
  )
  return payments.filter((p) => !superseded.has(p.id)).sort((a, b) => b.id - a.id)[0] ?? null
}

// D-67, D-77: the Operator attests the surcharge the server computed was
// received through the Tenant's eKasa. PIN-resolved Operator (D-48, FR-34).
export async function attestLateReturnSurcharge(
  repo: LateReturnSurchargeRepository,
  params: {
    tenantId: TenantId
    rentalAgreementId: number
    due: LateReturn | null
    method: OnSitePaymentMethod
    operatorId: string
    correction?: { supersedesId: number; reason: string }
  },
): Promise<LateReturnSurchargePayment> {
  const { tenantId, rentalAgreementId, due, method, operatorId, correction } = params
  if (!due) throw new LateReturnSurchargeNotDueError(rentalAgreementId)
  const current = currentLateReturnSurchargePayment(
    await repo.listLateReturnSurchargePayments(tenantId, rentalAgreementId),
  )
  if (!correction) {
    if (current) throw new LateReturnSurchargeAlreadyAttestedError(rentalAgreementId)
  } else {
    if (!correction.reason.trim())
      throw new LateReturnSurchargeCorrectionError('a reason is required')
    if (!current || current.id !== correction.supersedesId) {
      throw new LateReturnSurchargeCorrectionError('only the attestation in force can be corrected')
    }
  }
  return repo.insertLateReturnSurchargePayment(tenantId, {
    rentalAgreementId,
    amount: due.amount,
    method,
    operatorId,
    supersedesId: correction?.supersedesId ?? null,
    correctionReason: correction ? correction.reason.trim() : null,
  })
}

// D-77: Settlement waits for the attested surcharge when one is due.
export async function assertLateReturnSurchargeSettled(
  repo: LateReturnSurchargeRepository,
  params: { tenantId: TenantId; rentalAgreementId: number; due: LateReturn | null },
): Promise<void> {
  if (!params.due) return
  const current = currentLateReturnSurchargePayment(
    await repo.listLateReturnSurchargePayments(params.tenantId, params.rentalAgreementId),
  )
  if (!current) throw new LateReturnSurchargeNotSettledError(params.rentalAgreementId)
}

interface Row {
  id: number
  tenant_id: string
  rental_agreement_id: number
  amount_cents: number
  currency: MonetaryAmount['currency']
  method: OnSitePaymentMethod
  operator_id: string
  attested_at: Date
  supersedes_id: number | null
  correction_reason: string | null
}

function mapRow(row: Row): LateReturnSurchargePayment {
  return {
    id: row.id,
    tenantId: row.tenant_id as TenantId,
    rentalAgreementId: row.rental_agreement_id,
    amount: { amount: row.amount_cents, currency: row.currency },
    method: row.method,
    operatorId: row.operator_id,
    attestedAt: row.attested_at,
    supersedesId: row.supersedes_id,
    correctionReason: row.correction_reason,
  }
}

export function createPostgresLateReturnSurchargeRepository(
  sql: postgres.Sql | postgres.TransactionSql,
): LateReturnSurchargeRepository {
  return {
    async insertLateReturnSurchargePayment(tenantId, params) {
      try {
        const rows = await sql<Row[]>`
        insert into late_return_surcharge_payments (
          tenant_id, rental_agreement_id, amount_cents, currency, method, operator_id,
          supersedes_id, correction_reason
        ) values (
          ${tenantId}, ${params.rentalAgreementId}, ${params.amount.amount}, ${params.amount.currency},
          ${params.method}, ${params.operatorId}, ${params.supersedesId}, ${params.correctionReason}
        )
        returning *
      `
        return mapRow(rows[0]!)
      } catch (err) {
        // A concurrent attestation won the race the domain's read could not see
        // (Postgres unique_violation: one-original index or supersedes-once).
        if ((err as { code?: string })?.code === '23505') {
          throw params.supersedesId === null
            ? new LateReturnSurchargeAlreadyAttestedError(params.rentalAgreementId)
            : new LateReturnSurchargeCorrectionError(
                'only the attestation in force can be corrected',
              )
        }
        throw err
      }
    },

    async listLateReturnSurchargePayments(tenantId, rentalAgreementId) {
      const rows = await sql<Row[]>`
        select * from late_return_surcharge_payments
        where tenant_id = ${tenantId} and rental_agreement_id = ${rentalAgreementId}
        order by id
      `
      return rows.map(mapRow)
    },
  }
}
