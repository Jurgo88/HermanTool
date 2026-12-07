// S-30 Rezervácie against a real Postgres: the window (starts-in vs
// overlaps), the shown state (a lapsed Pending reads as Expired), the
// physical side from the RentalAgreement, the search, the row cap and
// Tenant isolation (FR-33).
//
// Self-skips when NUXT_DATABASE_URL is not set, matching every other
// integration suite in this repo.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type postgres from 'postgres'
import { createDatabaseClient } from '../../../server/utils/db'
import type { TenantId } from '../../../server/contexts/_shared'
import {
  listReservationRows,
  parseReservationListQuery,
} from '../../../server/utils/reservation-list-view'

const databaseUrl = process.env.NUXT_DATABASE_URL ?? ''
const today = '2026-12-07'

describe.skipIf(!databaseUrl)('Reservation list (integration, S-30)', () => {
  let sql: postgres.Sql
  let tenantId: TenantId
  let otherTenantId: TenantId
  let operatorId: string
  let assetTypeId: number
  let assetId: number

  async function group(tenant: TenantId, customer?: { name: string; phone: string }) {
    const [g] = await sql<{ id: number }[]>`
      insert into reservation_groups (tenant_id, payment_method)
      values (${tenant}, 'on_site') returning id
    `
    let customerId: number | null = null
    if (customer) {
      const [c] = await sql<{ id: number }[]>`
        insert into customers (tenant_id, reservation_group_id, name, email, phone, retention_deadline)
        values (${tenant}, ${g!.id}, ${customer.name}, 'x@example.sk', ${customer.phone}, now() + interval '3 years')
        returning id
      `
      customerId = c!.id
    }
    return { groupId: g!.id, customerId }
  }

  async function reservation(
    tenant: TenantId,
    groupId: number,
    startDay: string,
    endDay: string,
    state: 'pending' | 'confirmed' | 'cancelled' | 'expired' = 'confirmed',
    pendingExpiresAt = "now() + interval '30 minutes'",
    typeId = assetTypeId,
  ) {
    const [r] = await sql<{ id: number }[]>`
      insert into reservations (tenant_id, reservation_group_id, asset_type_id, start_day, end_day, state, pending_expires_at)
      values (${tenant}, ${groupId}, ${typeId}, ${startDay}, ${endDay}, ${state}, ${sql.unsafe(pendingExpiresAt)})
      returning id
    `
    return r!.id
  }

  const list = (query: Record<string, string>, tenant = tenantId, limit?: number) =>
    listReservationRows(sql, {
      tenantId: tenant,
      query: parseReservationListQuery(query, today),
      limit,
    })

  beforeEach(async () => {
    sql = createDatabaseClient(databaseUrl)
    await sql`truncate table rental_agreements, deliveries, customers, reservations, reservation_groups restart identity cascade`
    const [tenant] = await sql<{ id: string }[]>`select id from tenants order by created_at limit 1`
    tenantId = tenant!.id as TenantId
    const [other] = await sql<{ id: string }[]>`insert into tenants default values returning id`
    otherTenantId = other!.id as TenantId
    const [user] = await sql<{ id: string }[]>`insert into auth.users default values returning id`
    operatorId = user!.id
    const [type] = await sql<{ id: number }[]>`
      insert into asset_types (tenant_id, name) values (${tenantId}, 'Vŕtacie kladivo') returning id
    `
    assetTypeId = type!.id
    const [asset] = await sql<{ id: number }[]>`
      insert into assets (tenant_id, asset_type_id, status, registered_by_operator_id, status_changed_by_operator_id)
      values (${tenantId}, ${assetTypeId}, 'rentable', ${operatorId}, ${operatorId}) returning id
    `
    assetId = asset!.id
  })

  afterEach(async () => {
    await sql.end()
  })

  it('"upcoming" lists Reservations starting in the next 30 days, not running ones', async () => {
    const { groupId } = await group(tenantId, { name: 'Ján Novák', phone: '+421 900 111 222' })
    const starting = await reservation(tenantId, groupId, '2026-12-10', '2026-12-12')
    await reservation(tenantId, groupId, '2026-12-01', '2026-12-08') // running
    await reservation(tenantId, groupId, '2027-01-07', '2027-01-08') // beyond 30 days

    const { rows, truncated } = await list({})
    expect(truncated).toBe(false)
    expect(rows.map((r) => r.reservationId)).toEqual([starting])
    expect(rows[0]).toMatchObject({
      assetTypeName: 'Vŕtacie kladivo',
      startDay: '2026-12-10',
      endDay: '2026-12-12',
      paymentMethod: 'on_site',
      customerName: 'Ján Novák',
      hasDelivery: false,
      rentalAgreementId: null,
    })
  })

  it('"current" lists what overlaps today, with the physical side', async () => {
    const { groupId, customerId } = await group(tenantId, { name: 'Eva', phone: '0900' })
    const running = await reservation(tenantId, groupId, '2026-12-05', '2026-12-09')
    await reservation(tenantId, groupId, '2026-12-08', '2026-12-09')
    await sql`
      insert into rental_agreements (tenant_id, reservation_id, customer_id, asset_id, operator_id, terms_version, handover_out_recorded_at)
      values (${tenantId}, ${running}, ${customerId}, ${assetId}, ${operatorId}, 'v1', now())
    `
    const { rows } = await list({ window: 'current' })
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ reservationId: running, handoverInAt: null })
    expect(rows[0]!.rentalAgreementId).not.toBeNull()
  })

  it('shows a lapsed Pending as Expired and filters by the shown state', async () => {
    const { groupId } = await group(tenantId)
    const lapsed = await reservation(
      tenantId,
      groupId,
      '2026-12-10',
      '2026-12-10',
      'pending',
      "now() - interval '1 minute'",
    )
    const holding = await reservation(tenantId, groupId, '2026-12-11', '2026-12-11', 'pending')
    await reservation(tenantId, groupId, '2026-12-12', '2026-12-12', 'cancelled')

    expect((await list({})).rows.map((r) => [r.reservationId, r.state])).toEqual([
      [holding, 'pending'],
    ])
    expect((await list({ states: 'expired' })).rows.map((r) => [r.reservationId, r.state])).toEqual(
      [[lapsed, 'expired']],
    )
    expect((await list({ states: 'cancelled' })).rows).toHaveLength(1)
  })

  it('searches by name (wildcards literal) or by phone digits', async () => {
    const a = await group(tenantId, { name: 'Ján Novák', phone: '+421 900 111 222' })
    const b = await group(tenantId, { name: '100% Peter', phone: '0911 333 444' })
    const ra = await reservation(tenantId, a.groupId, '2026-12-10', '2026-12-10')
    const rb = await reservation(tenantId, b.groupId, '2026-12-10', '2026-12-10')

    expect((await list({ q: 'novák' })).rows.map((r) => r.reservationId)).toEqual([ra])
    expect((await list({ q: '900111' })).rows.map((r) => r.reservationId)).toEqual([ra])
    expect((await list({ q: '100%' })).rows.map((r) => r.reservationId)).toEqual([rb])
    expect((await list({ q: '%' })).rows.map((r) => r.reservationId)).toEqual([rb])
  })

  it('flags a truncated list', async () => {
    const { groupId } = await group(tenantId)
    for (let i = 0; i < 3; i++) await reservation(tenantId, groupId, '2026-12-10', '2026-12-10')
    const { rows, truncated } = await list({}, tenantId, 2)
    expect(rows).toHaveLength(2)
    expect(truncated).toBe(true)
  })

  it("never shows another Tenant's Reservations", async () => {
    const [otherType] = await sql<{ id: number }[]>`
      insert into asset_types (tenant_id, name) values (${otherTenantId}, 'Iné') returning id
    `
    const { groupId } = await group(otherTenantId)
    await reservation(
      otherTenantId,
      groupId,
      '2026-12-10',
      '2026-12-10',
      'confirmed',
      "now() + interval '30 minutes'",
      otherType!.id,
    )
    expect((await list({})).rows).toHaveLength(0)
    expect((await list({}, otherTenantId)).rows).toHaveLength(1)
  })
})
