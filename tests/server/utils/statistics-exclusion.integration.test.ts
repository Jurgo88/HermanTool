// D-94 against a real Postgres: a ReservationGroup kept out of Štatistiky —
// the latest row in force, put back by a later row, scoped by Tenant
// (FR-33), and left out of the reporting source's range reads while the
// "now" figures still count it.
//
// Self-skips when NUXT_DATABASE_URL is not set, matching every other
// integration suite in this repo.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type postgres from 'postgres'
import { createDatabaseClient } from '../../../server/utils/db'
import type { TenantId } from '../../../server/contexts/_shared'
import {
  countExcludedReservationGroups,
  listExcludedReservationGroupIds,
  recordStatisticsExclusion,
  ReservationGroupNotFoundError,
} from '../../../server/utils/statistics-exclusion'
import { createPostgresReportingSource } from '../../../server/utils/statistics-source'

const databaseUrl = process.env.NUXT_DATABASE_URL ?? ''
const range = { startDay: '2026-12-01', endDay: '2026-12-31' }

describe.skipIf(!databaseUrl)('Statistics exclusion (integration, D-94)', () => {
  let sql: postgres.Sql
  let tenantId: TenantId
  let otherTenantId: TenantId
  let operatorId: string
  let assetTypeId: number

  async function groupWithReservation(tenant: TenantId) {
    const [g] = await sql<{ id: number }[]>`
      insert into reservation_groups (tenant_id, payment_method)
      values (${tenant}, 'on_site') returning id
    `
    await sql`
      insert into reservations (tenant_id, reservation_group_id, asset_type_id, start_day, end_day, state, pending_expires_at)
      values (${tenant}, ${g!.id}, ${assetTypeId}, '2026-12-07', '2026-12-08', 'confirmed', now())
    `
    return g!.id
  }

  const mark = (groupId: number, excluded: boolean, tenant = tenantId) =>
    recordStatisticsExclusion(sql, {
      tenantId: tenant,
      reservationGroupId: groupId,
      excluded,
      note: 'Testovacia rezervácia.',
      operatorId,
    })

  beforeEach(async () => {
    sql = createDatabaseClient(databaseUrl)
    await sql`truncate table statistics_exclusions, rental_agreements, deliveries, customers, reservations, reservation_groups restart identity cascade`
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
  })

  afterEach(async () => {
    await sql.end()
  })

  it('keeps a marked group out of the range reads, and a later row puts it back', async () => {
    const trial = await groupWithReservation(tenantId)
    const real = await groupWithReservation(tenantId)
    const source = createPostgresReportingSource(sql)

    await mark(trial, true)
    const excluded = await source.listConfirmedReservationsOverlapping(tenantId, range)
    expect(excluded.map((r) => r.reservationGroupId)).toEqual([real])
    expect(await countExcludedReservationGroups(sql, tenantId)).toBe(1)
    expect([...(await listExcludedReservationGroupIds(sql, tenantId, [trial, real]))]).toEqual([
      trial,
    ])

    await mark(trial, false)
    const back = await source.listConfirmedReservationsOverlapping(tenantId, range)
    expect(back.map((r) => r.reservationGroupId).sort()).toEqual([trial, real].sort())
    expect(await countExcludedReservationGroups(sql, tenantId)).toBe(0)
  })

  it('appends; never rewrites (two rows for one group)', async () => {
    const trial = await groupWithReservation(tenantId)
    await mark(trial, true)
    await mark(trial, false)
    const [{ count }] = await sql<{ count: number }[]>`
      select count(*)::int as count from statistics_exclusions where reservation_group_id = ${trial}
    `
    expect(count).toBe(2)
  })

  it('refuses another Tenant’s group (FR-33)', async () => {
    const trial = await groupWithReservation(tenantId)
    await expect(mark(trial, true, otherTenantId)).rejects.toBeInstanceOf(
      ReservationGroupNotFoundError,
    )
    expect(await countExcludedReservationGroups(sql, tenantId)).toBe(0)
  })
})
