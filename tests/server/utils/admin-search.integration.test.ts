// #318 against a real Postgres: what the admin quick search finds, that an
// erased Customer is not found (D-69), and Tenant isolation (FR-33).
// Self-skips when NUXT_DATABASE_URL is not set.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type postgres from 'postgres'
import { createDatabaseClient } from '../../../server/utils/db'
import type { TenantId } from '../../../server/contexts/_shared'
import { parseSearchQuery, searchAdmin } from '../../../server/utils/admin-search'

const databaseUrl = process.env.NUXT_DATABASE_URL ?? ''

describe.skipIf(!databaseUrl)('Admin quick search (integration, #318)', () => {
  let sql: postgres.Sql
  let tenantId: TenantId
  let otherTenantId: TenantId
  let operatorId: string
  let assetTypeId: number

  const search = (q: string, tenant = tenantId) =>
    searchAdmin(sql, { tenantId: tenant, query: parseSearchQuery(q)! })

  async function groupWithCustomer(tenant: TenantId, name: string, phone: string, typeId: number) {
    const [g] = await sql<{ id: number }[]>`
      insert into reservation_groups (tenant_id, payment_method) values (${tenant}, 'on_site') returning id
    `
    await sql`
      insert into customers (tenant_id, reservation_group_id, name, email, phone, retention_deadline)
      values (${tenant}, ${g!.id}, ${name}, 'jan@example.sk', ${phone}, now() + interval '3 years')
    `
    await sql`
      insert into reservations (tenant_id, reservation_group_id, asset_type_id, start_day, end_day, state, pending_expires_at)
      values (${tenant}, ${g!.id}, ${typeId}, '2026-12-10', '2026-12-12', 'confirmed', now())
    `
    return g!.id
  }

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
      insert into asset_types (tenant_id, name) values (${tenantId}, 'Vŕtacie kladivo Search') returning id
    `
    assetTypeId = type!.id
  })

  afterEach(async () => {
    await sql.end()
  })

  it('finds a ReservationGroup by name, phone digits or group number', async () => {
    const groupId = await groupWithCustomer(
      tenantId,
      'Ján Hľadaný',
      '+421 900 555 777',
      assetTypeId,
    )

    for (const q of ['hľadan', '900555', `#${groupId}`]) {
      const result = await search(q)
      expect(result.reservationGroups.map((g) => g.reservationGroupId)).toContain(groupId)
    }
    expect((await search('hľadan')).reservationGroups[0]).toMatchObject({
      customerName: 'Ján Hľadaný',
      firstDay: '2026-12-10',
      listFrom: '2026-12-10',
      listTo: '2026-12-12',
      assetTypeNames: ['Vŕtacie kladivo Search'],
    })
  })

  it('does not find a Customer whose data was erased (D-69)', async () => {
    const groupId = await groupWithCustomer(
      tenantId,
      'Ján Zmazaný',
      '+421 900 000 111',
      assetTypeId,
    )
    await sql`
      update customers set name = '', email = '', phone = '', erased_at = now()
      where reservation_group_id = ${groupId}
    `
    expect((await search('zmazan')).reservationGroups).toEqual([])
    expect((await search(`#${groupId}`)).reservationGroups).toEqual([])
  })

  it('finds an Asset by the prefix of its bound tag, and an AssetType by name', async () => {
    const [asset] = await sql<{ id: number }[]>`
      insert into assets (tenant_id, asset_type_id, status, registered_by_operator_id, status_changed_by_operator_id)
      values (${tenantId}, ${assetTypeId}, 'rentable', ${operatorId}, ${operatorId}) returning id
    `
    await sql`
      insert into asset_tags (tenant_id, asset_id, tag_code, bound_by_operator_id)
      values (${tenantId}, ${asset!.id}, 'ZZSEARCH-01', ${operatorId})
    `
    expect((await search('zzsearch')).assets).toEqual([
      {
        assetId: asset!.id,
        tagCode: 'ZZSEARCH-01',
        assetTypeName: 'Vŕtacie kladivo Search',
        status: 'rentable',
      },
    ])
    expect((await search('kladivo search')).assetTypes.map((t) => t.assetTypeId)).toEqual([
      assetTypeId,
    ])
  })

  it("never returns another Tenant's records (FR-33)", async () => {
    const [otherType] = await sql<{ id: number }[]>`
      insert into asset_types (tenant_id, name) values (${otherTenantId}, 'Cudzie kladivo Search') returning id
    `
    await groupWithCustomer(otherTenantId, 'Ján Cudzí', '+421 900 999 888', otherType!.id)

    const result = await search('cudz')
    expect(result.reservationGroups).toEqual([])
    expect(result.assetTypes).toEqual([])
  })
})
