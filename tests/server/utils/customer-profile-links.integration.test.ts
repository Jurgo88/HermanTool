// D-82 against a real Postgres: migration 20261211160000, linking
// ReservationGroups to a CustomerProfile, "Moje rezervácie", deleting a
// profile, and Tenant isolation (FR-33). Self-skips without NUXT_DATABASE_URL.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type postgres from 'postgres'
import { createDatabaseClient } from '../../../server/utils/db'
import type { TenantId } from '../../../server/contexts/_shared'
import {
  createPostgresCustomerProfileRepository,
  ensureCustomerProfile,
} from '../../../server/contexts/customer-identity-compliance'
import {
  linkGroupToProfile,
  linkGuestGroupsByEmail,
  listProfileReservationGroups,
} from '../../../server/utils/customer-profile-links'

const databaseUrl = process.env.NUXT_DATABASE_URL ?? ''

describe.skipIf(!databaseUrl)('CustomerProfile links (integration, D-82)', () => {
  let sql: postgres.Sql
  let tenantId: TenantId
  let otherTenantId: TenantId
  let assetTypeId: number
  let authIdentityId: string

  async function guestGroup(
    tenant: TenantId,
    email: string,
    typeId: number,
    opts: { pendingLapsed?: boolean } = {},
  ) {
    const [g] = await sql<{ id: number }[]>`
      insert into reservation_groups (tenant_id, payment_method) values (${tenant}, 'on_site') returning id
    `
    await sql`
      insert into customers (tenant_id, reservation_group_id, name, email, phone, retention_deadline)
      values (${tenant}, ${g!.id}, 'Jana', ${email}, '+421900000000', now() + interval '3 years')
    `
    await sql`
      insert into reservations (tenant_id, reservation_group_id, asset_type_id, start_day, end_day, state, pending_expires_at)
      values (${tenant}, ${g!.id}, ${typeId}, '2026-12-10', '2026-12-12',
        ${opts.pendingLapsed ? 'pending' : 'confirmed'},
        ${opts.pendingLapsed ? sql`now() - interval '1 hour'` : sql`now()`})
    `
    return g!.id
  }

  beforeEach(async () => {
    sql = createDatabaseClient(databaseUrl)
    await sql`truncate table rental_agreements, deliveries, customers, reservations, reservation_groups, customer_profiles restart identity cascade`
    const [tenant] = await sql<{ id: string }[]>`select id from tenants order by created_at limit 1`
    tenantId = tenant!.id as TenantId
    const [other] = await sql<{ id: string }[]>`insert into tenants default values returning id`
    otherTenantId = other!.id as TenantId
    const [identity] = await sql<
      { id: string }[]
    >`insert into auth.users default values returning id`
    authIdentityId = identity!.id
    const [type] = await sql<{ id: number }[]>`
      insert into asset_types (tenant_id, name) values (${tenantId}, 'Kladivo Profil') returning id
    `
    assetTypeId = type!.id
  })

  afterEach(async () => {
    await sql.end()
  })

  const signIn = () =>
    ensureCustomerProfile(createPostgresCustomerProfileRepository(sql), {
      tenantId,
      authIdentityId,
      email: 'Jana@Example.sk',
    })

  it('links earlier guest groups with the same verified e-mail — not erased ones, not another Tenant (FR-33)', async () => {
    const mine = await guestGroup(tenantId, 'jana@example.sk', assetTypeId)
    const erased = await guestGroup(tenantId, 'jana@example.sk', assetTypeId)
    await sql`update customers set erased_at = now() where reservation_group_id = ${erased}`
    await guestGroup(tenantId, 'peter@example.sk', assetTypeId)
    const [otherType] = await sql<{ id: number }[]>`
      insert into asset_types (tenant_id, name) values (${otherTenantId}, 'Cudzie') returning id
    `
    await guestGroup(otherTenantId, 'jana@example.sk', otherType!.id)

    const { profile } = await signIn()
    const linked = await linkGuestGroupsByEmail(sql, {
      tenantId,
      profileId: profile.id,
      emailNormalised: profile.emailNormalised,
    })

    expect(linked).toBe(1)
    const groups = await listProfileReservationGroups(sql, { tenantId, profileId: profile.id })
    expect(groups.map((g) => g.reservationGroupId)).toEqual([mine])
  })

  it('lists a checkout made while signed in, showing a lapsed Pending as Expired (D-18)', async () => {
    const { profile } = await signIn()
    const group = await guestGroup(tenantId, 'ina@example.sk', assetTypeId, { pendingLapsed: true })
    await linkGroupToProfile(sql, { tenantId, reservationGroupId: group, profileId: profile.id })

    const [listed] = await listProfileReservationGroups(sql, { tenantId, profileId: profile.id })
    expect(listed!.lines[0]).toMatchObject({
      assetTypeName: 'Kladivo Profil',
      state: 'expired',
      handedOut: false,
      returned: false,
    })
  })

  it('deleting the profile clears the links and keeps the groups and their Customers', async () => {
    const group = await guestGroup(tenantId, 'jana@example.sk', assetTypeId)
    const { profile } = await signIn()
    await linkGroupToProfile(sql, { tenantId, reservationGroupId: group, profileId: profile.id })
    await createPostgresCustomerProfileRepository(sql).delete(tenantId, profile.id)

    const [row] = await sql<{ customer_profile_id: number | null }[]>`
      select customer_profile_id from reservation_groups where id = ${group}
    `
    expect(row!.customer_profile_id).toBeNull()
    const customers = await sql`select id from customers where reservation_group_id = ${group}`
    expect(customers).toHaveLength(1)
  })

  it('accepts "profile" as a consent source (migration 20261211160000)', async () => {
    await expect(sql`
      insert into marketing_consent_events (tenant_id, email_normalised, granted, consent_text_version, source)
      values (${tenantId}, 'jana@example.sk', true, 'v1', 'profile')
    `).resolves.toBeDefined()
  })
})
