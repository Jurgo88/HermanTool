// Integration tests for the late-return surcharge migration
// (supabase/migrations/20261207150000_late_return_surcharge.sql, D-77, #289)
// against a real Postgres: RLS, the supersede/reason check, and the
// one-original index under concurrency.
//
// Self-skips when NUXT_DATABASE_URL is not set, matching every other
// integration suite in this repo.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type postgres from 'postgres'
import { createDatabaseClient } from '../../../../server/utils/db'
import type { TenantId } from '../../../../server/contexts/_shared'
import { createPostgresAssetRegistryRepository } from '../../../../server/contexts/asset-registry/repository'
import { checkoutReservationGroup } from '../../../../server/contexts/availability-reservation/reservation'
import { createPostgresAvailabilityReservationRepository } from '../../../../server/contexts/availability-reservation/repository'
import { createCustomer } from '../../../../server/contexts/customer-identity-compliance/customer'
import { createPostgresCustomerIdentityComplianceRepository } from '../../../../server/contexts/customer-identity-compliance/repository'
import {
  LateReturnSurchargeAlreadyAttestedError,
  attestLateReturnSurcharge,
  createPostgresLateReturnSurchargeRepository,
  currentLateReturnSurchargePayment,
} from '../../../../server/contexts/handover-possession/late-return'
import { createPostgresHandoverPossessionRepository } from '../../../../server/contexts/handover-possession/repository'

const databaseUrl = process.env.NUXT_DATABASE_URL ?? ''
const due = {
  lateMinutes: 15,
  startedHours: 1,
  amount: { amount: 500, currency: 'EUR' as const },
  capped: false,
}

describe.skipIf(!databaseUrl)('Late-return surcharge migration (integration, D-77)', () => {
  let sql: postgres.Sql
  let tenantId: TenantId
  let operatorId: string
  let rentalAgreementId: number

  beforeEach(async () => {
    sql = createDatabaseClient(databaseUrl)
    await sql`truncate table late_return_surcharge_payments restart identity cascade`
    await sql`truncate table deposit_returned restart identity cascade`
    await sql`truncate table deposit_taken, condition_reports, rental_agreements restart identity cascade`
    await sql`truncate table identity_verifications restart identity cascade`
    await sql`truncate table identity_evidence_access_events, identity_evidence, customers restart identity cascade`
    await sql`truncate table reservations, reservation_groups, asset_type_day_holds, asset_type_slot_holds restart identity cascade`
    await sql`truncate table asset_status_events, asset_tags, assets, asset_types restart identity cascade`

    const [{ id: seededTenantId }] = await sql<
      { id: string }[]
    >`select id from tenants order by created_at limit 1`
    tenantId = seededTenantId as TenantId
    const [{ id: seededOperatorId }] = await sql<
      { id: string }[]
    >`select id from operators order by created_at limit 1`
    operatorId = seededOperatorId
    const [{ id: assetTypeId }] = await sql<{ id: number }[]>`
      insert into asset_types (tenant_id) values (${tenantId}) returning id
    `

    const asset = await createPostgresAssetRegistryRepository(sql).insertAsset(tenantId, {
      assetTypeId,
      status: 'rentable',
      operatorId,
    })
    const { reservations } = await checkoutReservationGroup(
      createPostgresAvailabilityReservationRepository(sql),
      {
        tenantId,
        lines: [
          {
            assetTypeId,
            period: {
              startDay: '2026-12-14',
              endDay: '2026-12-14',
              startMinute: 540,
              endMinute: 660,
            },
          },
        ],
        intraDay: { bufferMinutes: 30 },
        paymentMethod: 'on_site',
      },
    )
    const customer = await createCustomer(createPostgresCustomerIdentityComplianceRepository(sql), {
      tenantId,
      reservationGroupId: reservations[0]!.reservationGroupId,
      name: 'Jana Nováková',
      email: 'jana@example.sk',
      phone: '+421900000000',
    })
    const now = new Date()
    const agreement = await createPostgresHandoverPossessionRepository(sql).insertRentalAgreement(
      tenantId,
      {
        reservationId: reservations[0]!.id,
        customerId: customer.id,
        assetId: asset.id,
        operatorId,
        termsVersion: 'v1',
        handoverOutAt: now,
        handoverOutRecordedAt: now,
        handoverOutBackdateReason: null,
      },
    )
    rentalAgreementId = agreement.id
  })

  afterEach(async () => {
    await sql?.end()
  })

  it('has RLS enabled with no policies', async () => {
    const [row] = await sql<{ relrowsecurity: boolean }[]>`
      select relrowsecurity from pg_class where relname = 'late_return_surcharge_payments'
    `
    expect(row?.relrowsecurity).toBe(true)
    const [{ count }] = await sql<{ count: number }[]>`
      select count(*)::int as count from pg_policies where tablename = 'late_return_surcharge_payments'
    `
    expect(count).toBe(0)
  })

  it('stores the attestation with currency and Operator, and a correction supersedes it with a reason', async () => {
    const repo = createPostgresLateReturnSurchargeRepository(sql)
    const first = await attestLateReturnSurcharge(repo, {
      tenantId,
      rentalAgreementId,
      due,
      method: 'cash',
      operatorId,
    })
    expect(first).toMatchObject({
      amount: due.amount,
      method: 'cash',
      operatorId,
      supersedesId: null,
    })

    const corrected = await attestLateReturnSurcharge(repo, {
      tenantId,
      rentalAgreementId,
      due,
      method: 'qr',
      operatorId,
      correction: { supersedesId: first.id, reason: 'zlá metóda' },
    })
    const all = await repo.listLateReturnSurchargePayments(tenantId, rentalAgreementId)
    expect(currentLateReturnSurchargePayment(all)?.id).toBe(corrected.id)

    await expect(sql`
      insert into late_return_surcharge_payments (tenant_id, rental_agreement_id, amount_cents, method, operator_id, supersedes_id)
      values (${tenantId}, ${rentalAgreementId}, 500, 'cash', ${operatorId}, ${corrected.id})
    `).rejects.toThrow()
  })

  it('lets only one of two concurrent first attestations land', async () => {
    const attempt = () =>
      attestLateReturnSurcharge(createPostgresLateReturnSurchargeRepository(sql), {
        tenantId,
        rentalAgreementId,
        due,
        method: 'cash',
        operatorId,
      })
    const results = await Promise.allSettled([attempt(), attempt()])
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1)
    const rejected = results.find((r) => r.status === 'rejected') as PromiseRejectedResult
    expect(rejected.reason).toBeInstanceOf(LateReturnSurchargeAlreadyAttestedError)
  })
})
