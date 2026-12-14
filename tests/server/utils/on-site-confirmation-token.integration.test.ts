// Integration tests for the on-site confirmation link (D-65, #215) and its
// withdrawal after a failed send (#285), against a real Postgres: one link
// per group, and a link whose e-mail never went out can be issued afresh.
//
// Self-skips when NUXT_DATABASE_URL is not set, matching every other
// integration suite in this repo.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type postgres from 'postgres'
import { createDatabaseClient } from '../../../server/utils/db'
import type { TenantId } from '../../../server/contexts/_shared'
import {
  findOnSiteConfirmationLink,
  issueOnSiteConfirmationToken,
  markOnSiteConfirmationTokenUsed,
  resolveOnSiteConfirmationToken,
  withdrawOnSiteConfirmationToken,
} from '../../../server/utils/on-site-payment'

const databaseUrl = process.env.NUXT_DATABASE_URL ?? ''

describe.skipIf(!databaseUrl)('On-site confirmation link (integration, #285)', () => {
  let sql: postgres.Sql
  let tenantId: TenantId
  let groupId: number

  beforeEach(async () => {
    sql = createDatabaseClient(databaseUrl)
    const [tenant] = await sql<{ id: string }[]>`select id from tenants order by created_at limit 1`
    tenantId = tenant!.id as TenantId
    const [group] = await sql<{ id: number }[]>`
      insert into reservation_groups (tenant_id) values (${tenantId}) returning id
    `
    groupId = group!.id
  })

  afterEach(async () => {
    await sql`delete from on_site_confirmation_tokens where reservation_group_id = ${groupId}`
    await sql`delete from reservation_groups where id = ${groupId}`
    await sql?.end()
  })

  it('issues one link per group; a second request gets none', async () => {
    const token = await issueOnSiteConfirmationToken(sql, { tenantId, reservationGroupId: groupId })
    expect(token).not.toBeNull()
    expect(
      await issueOnSiteConfirmationToken(sql, { tenantId, reservationGroupId: groupId }),
    ).toBeNull()
  })

  it('after a failed send, withdraws the link so a retry issues a working one', async () => {
    const first = await issueOnSiteConfirmationToken(sql, { tenantId, reservationGroupId: groupId })
    await withdrawOnSiteConfirmationToken(sql, {
      tenantId,
      reservationGroupId: groupId,
      token: first!,
    })

    expect(await resolveOnSiteConfirmationToken(sql, { tenantId, token: first! })).toBeNull()
    const second = await issueOnSiteConfirmationToken(sql, {
      tenantId,
      reservationGroupId: groupId,
    })
    expect(second).not.toBeNull()
    expect(await resolveOnSiteConfirmationToken(sql, { tenantId, token: second! })).toMatchObject({
      reservationGroupId: groupId,
    })
  })

  it('never withdraws a link that was used, or another token of the group', async () => {
    const token = await issueOnSiteConfirmationToken(sql, { tenantId, reservationGroupId: groupId })
    await withdrawOnSiteConfirmationToken(sql, {
      tenantId,
      reservationGroupId: groupId,
      token: 'not-it',
    })
    expect(await resolveOnSiteConfirmationToken(sql, { tenantId, token: token! })).not.toBeNull()

    await sql`update on_site_confirmation_tokens set used_at = now() where reservation_group_id = ${groupId}`
    await withdrawOnSiteConfirmationToken(sql, {
      tenantId,
      reservationGroupId: groupId,
      token: token!,
    })
    const [{ count }] = await sql<{ count: number }[]>`
      select count(*)::int as count from on_site_confirmation_tokens where reservation_group_id = ${groupId}
    `
    expect(count).toBe(1)
  })

  // D-83: the page confirms on open, so the link is opened again routinely.
  it('finds a used link as used, even past its expiry, and an unused expired one not at all', async () => {
    const token = await issueOnSiteConfirmationToken(sql, { tenantId, reservationGroupId: groupId })
    const found = await findOnSiteConfirmationLink(sql, { tenantId, token: token! })
    expect(found).toMatchObject({ reservationGroupId: groupId, used: false })

    expect(await markOnSiteConfirmationTokenUsed(sql, { tenantId, id: found!.id })).toBe(true)
    // A racing second request does not mark it again.
    expect(await markOnSiteConfirmationTokenUsed(sql, { tenantId, id: found!.id })).toBe(false)

    await sql`update on_site_confirmation_tokens set expires_at = now() - interval '1 day' where id = ${found!.id}`
    expect(await findOnSiteConfirmationLink(sql, { tenantId, token: token! })).toMatchObject({
      used: true,
    })

    await sql`update on_site_confirmation_tokens set used_at = null where id = ${found!.id}`
    expect(await findOnSiteConfirmationLink(sql, { tenantId, token: token! })).toBeNull()
  })

  it('is scoped by Tenant (FR-33)', async () => {
    const token = await issueOnSiteConfirmationToken(sql, { tenantId, reservationGroupId: groupId })
    expect(
      await findOnSiteConfirmationLink(sql, {
        tenantId: '00000000-0000-0000-0000-000000000000' as TenantId,
        token: token!,
      }),
    ).toBeNull()
  })
})
