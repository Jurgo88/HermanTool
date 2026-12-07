// Integration tests for the Customer Identity & Compliance migration
// (supabase/migrations/20260729130000_customer_identity_compliance_foundation.sql)
// against a real Postgres, mirroring
// tests/server/contexts/payments/payment.integration.test.ts.
//
// Self-skips when NUXT_DATABASE_URL is not set, matching every other
// integration suite in this repo.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type postgres from 'postgres'
import { createDatabaseClient } from '../../../../server/utils/db'
import type { TenantId } from '../../../../server/contexts/_shared'
import {
  issueCustomerAccessLink,
  resolveCustomerAccessLink,
  revokeCustomerAccessLinksForCustomer,
} from '../../../../server/contexts/customer-identity-compliance/customer-access-link'
import { createPostgresCustomerIdentityComplianceRepository } from '../../../../server/contexts/customer-identity-compliance/repository'
import {
  eraseExpiredCustomers,
  eraseExpiredIdentityEvidence,
  reanchorRetentionDeadlineForCustomer,
} from '../../../../server/contexts/customer-identity-compliance/retention'
import {
  createPostgresMarketingConsentRepository,
  eraseWithdrawnMarketingConsents,
  issueMarketingUnsubscribeToken,
  recordCheckoutMarketingConsent,
  withdrawMarketingConsent,
} from '../../../../server/contexts/customer-identity-compliance/marketing-consent'
import { createPostgresLogisticsDeliveryRepository } from '../../../../server/contexts/logistics-delivery/repository'
import { createPostgresNotificationRepository } from '../../../../server/contexts/notification/repository'
import { createFakeIdentityEvidenceStorageGateway } from './fake-gateway'

const databaseUrl = process.env.NUXT_DATABASE_URL ?? ''

describe.skipIf(!databaseUrl)('Customer Identity & Compliance migration (integration)', () => {
  let sql: postgres.Sql
  let tenantId: TenantId
  let operatorId: string
  let reservationGroupId: number

  beforeEach(async () => {
    sql = createDatabaseClient(databaseUrl)

    await sql`truncate table identity_verifications restart identity cascade`
    await sql`truncate table identity_evidence_access_events, identity_evidence restart identity cascade`
    await sql`truncate table customer_access_links, customers restart identity cascade`
    await sql`truncate table reservations, reservation_groups, asset_type_day_holds, asset_type_slot_holds restart identity cascade`

    const [{ id: seededTenantId }] = await sql<{ id: string }[]>`
      select id from tenants order by created_at limit 1
    `
    tenantId = seededTenantId as TenantId

    const [{ id: seededOperatorId }] = await sql<{ id: string }[]>`
      select id from operators order by created_at limit 1
    `
    operatorId = seededOperatorId

    const [{ id: groupId }] = await sql<{ id: number }[]>`
      insert into reservation_groups (tenant_id) values (${tenantId}) returning id
    `
    reservationGroupId = groupId
  })

  afterEach(async () => {
    await sql?.end()
  })

  it('has RLS enabled with no policies on all four tables', async () => {
    const rows = await sql<{ relname: string; relrowsecurity: boolean }[]>`
      select relname, relrowsecurity from pg_class
      where relname in ('customers', 'identity_evidence', 'identity_evidence_access_events', 'identity_verifications')
    `
    expect(rows).toHaveLength(4)
    expect(rows.every((r) => r.relrowsecurity)).toBe(true)

    const policyCount = await sql<{ count: string }[]>`
      select count(*)::text as count from pg_policies
      where tablename in ('customers', 'identity_evidence', 'identity_evidence_access_events', 'identity_verifications')
    `
    expect(policyCount[0]?.count).toBe('0')
  })

  it('enforces at most one Customer per ReservationGroup (D-14)', async () => {
    const repo = createPostgresCustomerIdentityComplianceRepository(sql)
    await repo.insertCustomer(tenantId, {
      reservationGroupId,
      name: 'Jana Nováková',
      email: 'jana@example.sk',
      phone: '+421900000000',
      retentionDeadline: new Date('2099-01-01T00:00:00.000Z'),
    })

    await expect(
      repo.insertCustomer(tenantId, {
        reservationGroupId,
        name: 'Iné Meno',
        email: 'ine@example.sk',
        phone: '+421900000001',
        retentionDeadline: new Date('2099-01-01T00:00:00.000Z'),
      }),
    ).rejects.toThrow()
  })

  it('rejects an IdentityEvidence row with no retention_deadline at the database level (FR-12, P7)', async () => {
    const repo = createPostgresCustomerIdentityComplianceRepository(sql)
    const customer = await repo.insertCustomer(tenantId, {
      reservationGroupId,
      name: 'Jana Nováková',
      email: 'jana@example.sk',
      phone: '+421900000000',
      retentionDeadline: new Date('2099-01-01T00:00:00.000Z'),
    })

    await expect(
      sql`insert into identity_evidence (tenant_id, customer_id, object_key) values (${tenantId}, ${customer.id}, 'obj-1')`,
    ).rejects.toThrow()
  })

  it('round-trips IdentityEvidence and an attributed access event (NFR-06)', async () => {
    const repo = createPostgresCustomerIdentityComplianceRepository(sql)
    const customer = await repo.insertCustomer(tenantId, {
      reservationGroupId,
      name: 'Jana Nováková',
      email: 'jana@example.sk',
      phone: '+421900000000',
      retentionDeadline: new Date('2099-01-01T00:00:00.000Z'),
    })
    const evidence = await repo.insertIdentityEvidence(tenantId, {
      customerId: customer.id,
      objectKey: 'obj-1',
      retentionDeadline: new Date(Date.now() + 86_400_000),
    })

    const accessEvent = await repo.insertIdentityEvidenceAccessEvent(tenantId, {
      identityEvidenceId: evidence.id,
      operatorId,
    })

    expect(accessEvent.operatorId).toBe(operatorId)
  })

  it('enforces reason iff rejected at the database level (FR-15)', async () => {
    const repo = createPostgresCustomerIdentityComplianceRepository(sql)
    const customer = await repo.insertCustomer(tenantId, {
      reservationGroupId,
      name: 'Jana Nováková',
      email: 'jana@example.sk',
      phone: '+421900000000',
      retentionDeadline: new Date('2099-01-01T00:00:00.000Z'),
    })
    const evidence = await repo.insertIdentityEvidence(tenantId, {
      customerId: customer.id,
      objectKey: 'obj-1',
      retentionDeadline: new Date(Date.now() + 86_400_000),
    })

    // rejected with no reason
    await expect(
      sql`
        insert into identity_verifications (tenant_id, customer_id, identity_evidence_id, operator_id, outcome)
        values (${tenantId}, ${customer.id}, ${evidence.id}, ${operatorId}, 'rejected')
      `,
    ).rejects.toThrow()

    // verified with a reason
    await expect(
      sql`
        insert into identity_verifications (
          tenant_id, customer_id, identity_evidence_id, operator_id, outcome, reason
        ) values (
          ${tenantId}, ${customer.id}, ${evidence.id}, ${operatorId}, 'verified', 'unnecessary reason'
        )
      `,
    ).rejects.toThrow()
  })

  it('round-trips IdentityVerification and FR-14\'s hasSuccessfulIdentityVerification query', async () => {
    const repo = createPostgresCustomerIdentityComplianceRepository(sql)
    const customer = await repo.insertCustomer(tenantId, {
      reservationGroupId,
      name: 'Jana Nováková',
      email: 'jana@example.sk',
      phone: '+421900000000',
      retentionDeadline: new Date('2099-01-01T00:00:00.000Z'),
    })
    const evidence = await repo.insertIdentityEvidence(tenantId, {
      customerId: customer.id,
      objectKey: 'obj-1',
      retentionDeadline: new Date(Date.now() + 86_400_000),
    })

    expect(await repo.hasSuccessfulIdentityVerification(tenantId, customer.id)).toBe(false)

    await repo.insertIdentityVerification(tenantId, {
      customerId: customer.id,
      identityEvidenceId: evidence.id,
      operatorId,
      outcome: 'rejected',
      reason: 'Blurry photo',
    })
    expect(await repo.hasSuccessfulIdentityVerification(tenantId, customer.id)).toBe(false)

    await repo.insertIdentityVerification(tenantId, {
      customerId: customer.id,
      identityEvidenceId: evidence.id,
      operatorId,
      outcome: 'verified',
      reason: null,
    })
    expect(await repo.hasSuccessfulIdentityVerification(tenantId, customer.id)).toBe(true)
  })

  it('has RLS enabled with no policies on customer_access_links', async () => {
    const rows = await sql<{ relrowsecurity: boolean }[]>`
      select relrowsecurity from pg_class where relname = 'customer_access_links'
    `
    expect(rows).toHaveLength(1)
    expect(rows[0]?.relrowsecurity).toBe(true)

    const policyCount = await sql<{ count: string }[]>`
      select count(*)::text as count from pg_policies where tablename = 'customer_access_links'
    `
    expect(policyCount[0]?.count).toBe('0')
  })

  it('enforces a unique token_hash at the database level', async () => {
    const repo = createPostgresCustomerIdentityComplianceRepository(sql)
    const customer = await repo.insertCustomer(tenantId, {
      reservationGroupId,
      name: 'Jana Nováková',
      email: 'jana@example.sk',
      phone: '+421900000000',
      retentionDeadline: new Date('2099-01-01T00:00:00.000Z'),
    })
    const expiresAt = new Date(Date.now() + 86_400_000)
    await repo.insertCustomerAccessLink(tenantId, { customerId: customer.id, tokenHash: 'same-hash', expiresAt })

    await expect(
      repo.insertCustomerAccessLink(tenantId, { customerId: customer.id, tokenHash: 'same-hash', expiresAt }),
    ).rejects.toThrow()
  })

  it('end-to-end: issue -> resolve -> revoke, against a real Postgres (D-23, FR-39)', async () => {
    const repo = createPostgresCustomerIdentityComplianceRepository(sql)
    const customer = await repo.insertCustomer(tenantId, {
      reservationGroupId,
      name: 'Jana Nováková',
      email: 'jana@example.sk',
      phone: '+421900000000',
      retentionDeadline: new Date('2099-01-01T00:00:00.000Z'),
    })

    const { token } = await issueCustomerAccessLink(repo, { tenantId, customerId: customer.id })
    const resolved = await resolveCustomerAccessLink(repo, { tenantId, token })
    expect(resolved?.customerId).toBe(customer.id)

    await revokeCustomerAccessLinksForCustomer(repo, { tenantId, customerId: customer.id })
    expect(await resolveCustomerAccessLink(repo, { tenantId, token })).toBeNull()
  })

  it('erases expired IdentityEvidence, records erasedAt, and excludes it from further candidate scans (FR-16, W10)', async () => {
    const repo = createPostgresCustomerIdentityComplianceRepository(sql)
    const gateway = createFakeIdentityEvidenceStorageGateway()
    const customer = await repo.insertCustomer(tenantId, {
      reservationGroupId,
      name: 'Jana Nováková',
      email: 'jana@example.sk',
      phone: '+421900000000',
      retentionDeadline: new Date('2099-01-01T00:00:00.000Z'),
    })
    await repo.insertIdentityEvidence(tenantId, {
      customerId: customer.id,
      objectKey: 'obj-expired',
      retentionDeadline: new Date('2026-01-01T00:00:00.000Z'),
    })

    const now = new Date('2026-02-01T00:00:00.000Z')
    const erased = await eraseExpiredIdentityEvidence({ repo, gateway }, { tenantId, now })

    expect(erased).toHaveLength(1)
    expect(erased[0]!.erasedAt).toEqual(now)
    expect(gateway.deletedObjectKeys).toEqual(['obj-expired'])

    const second = await eraseExpiredIdentityEvidence({ repo, gateway }, { tenantId, now })
    expect(second).toHaveLength(0)
  })

  it('re-anchors a Customer\'s IdentityEvidence deadline to 365 days after Settlement (D-36, D-61)', async () => {
    const repo = createPostgresCustomerIdentityComplianceRepository(sql)
    const customer = await repo.insertCustomer(tenantId, {
      reservationGroupId,
      name: 'Jana Nováková',
      email: 'jana@example.sk',
      phone: '+421900000000',
      retentionDeadline: new Date('2099-01-01T00:00:00.000Z'),
    })
    await repo.insertIdentityEvidence(tenantId, {
      customerId: customer.id,
      objectKey: 'obj-1',
      retentionDeadline: new Date(Date.now() + 86_400_000),
    })

    const settledAt = new Date('2026-10-20T10:00:00.000Z')
    const [reanchored] = await reanchorRetentionDeadlineForCustomer(repo, {
      tenantId,
      customerId: customer.id,
      settledAt,
    })

    expect(reanchored!.retentionDeadline).toEqual(new Date(settledAt.getTime() + 365 * 86_400_000))
  })
  // P7, D-69, IR-07 (#75): migration 20261203090000.
  describe('Customer retention (D-69)', () => {
    const insertJana = (repo: ReturnType<typeof createPostgresCustomerIdentityComplianceRepository>, deadline: Date) =>
      repo.insertCustomer(tenantId, {
        reservationGroupId,
        name: 'Jana Nováková',
        email: 'jana@example.sk',
        phone: '+421900000000',
        retentionDeadline: deadline,
      })

    it('ties the erased state to blank personal data at the database level', async () => {
      const repo = createPostgresCustomerIdentityComplianceRepository(sql)
      const customer = await insertJana(repo, new Date('2029-12-03T00:00:00.000Z'))

      await expect(sql`update customers set erased_at = now() where id = ${customer.id}`).rejects.toThrow(
        /customers_erasure_state_check/,
      )
      await expect(sql`update customers set email = '' where id = ${customer.id}`).rejects.toThrow(
        /customers_erasure_state_check/,
      )
    })

    it('refuses a Customer without a retention deadline at the database level (D-30 contract step, #261)', async () => {
      const repo = createPostgresCustomerIdentityComplianceRepository(sql)
      const customer = await insertJana(repo, new Date('2029-12-03T00:00:00.000Z'))

      await expect(
        sql`update customers set retention_deadline = null where id = ${customer.id}`,
      ).rejects.toThrow(/retention_deadline/)
    })

    it('extends the deadline only forward, and never on an erased row', async () => {
      const repo = createPostgresCustomerIdentityComplianceRepository(sql)
      const customer = await insertJana(repo, new Date('2029-12-03T00:00:00.000Z'))

      const later = await repo.extendCustomerRetentionDeadline(tenantId, customer.id, new Date('2029-12-10T00:00:00.000Z'))
      expect(later!.retentionDeadline).toEqual(new Date('2029-12-10T00:00:00.000Z'))

      const earlier = await repo.extendCustomerRetentionDeadline(tenantId, customer.id, new Date('2029-01-01T00:00:00.000Z'))
      expect(earlier!.retentionDeadline).toEqual(new Date('2029-12-10T00:00:00.000Z'))

      await repo.markCustomerErased(tenantId, customer.id, new Date('2030-01-01T00:00:00.000Z'))
      expect(
        await repo.extendCustomerRetentionDeadline(tenantId, customer.id, new Date('2031-01-01T00:00:00.000Z')),
      ).toBeNull()
    })

    it('erases end-to-end: anonymises the row, blanks dispatch addresses, revokes the link, and runs only once', async () => {
      const repo = createPostgresCustomerIdentityComplianceRepository(sql)
      const notificationRepo = createPostgresNotificationRepository(sql)
      const customer = await insertJana(repo, new Date('2029-12-03T00:00:00.000Z'))
      await notificationRepo.insertNotificationDispatch(tenantId, {
        customerId: customer.id,
        kind: 'confirmation',
        referenceId: reservationGroupId,
        to: 'jana@example.sk',
        subject: 'Potvrdenie',
        providerMessageId: 'msg-1',
      })
      await issueCustomerAccessLink(repo, { tenantId, customerId: customer.id })
      const deliveryRepo = createPostgresLogisticsDeliveryRepository(sql)
      await deliveryRepo.insertDelivery(tenantId, {
        reservationGroupId,
        leg: 'delivery',
        timeWindow: 'morning',
        requestedTime: '09:30',
        outsideZone: true,
        municipalityId: null,
        address: 'Hlavná 1, Senec',
        fee: null,
      })
      const now = new Date('2030-01-01T03:15:00.000Z')
      const run = () =>
        eraseExpiredCustomers(repo, {
          tenantId,
          now,
          hasUnresolvedPossession: async () => false,
          eraseConditionReportPhotos: async () => {},
          eraseDeliveryAddresses: async (groupId) => {
            await deliveryRepo.eraseAddressesForGroup(tenantId, groupId, now)
          },
          eraseNotificationRecipients: async (customerId) => {
            await notificationRepo.eraseRecipientAddressesForCustomer(tenantId, customerId, now)
          },
        })

      const first = await run()

      expect(first.erased.map((c) => c.id)).toEqual([customer.id])
      const [row] = await sql<{ name: string; email: string; phone: string; erased_at: Date }[]>`
        select name, email, phone, erased_at from customers where id = ${customer.id}
      `
      expect(row).toEqual({ name: '', email: '', phone: '', erased_at: now })
      const dispatches = await sql<{ to_address: string; recipient_erased_at: Date }[]>`
        select to_address, recipient_erased_at from notification_dispatches where customer_id = ${customer.id}
      `
      expect(dispatches).toEqual([{ to_address: '', recipient_erased_at: now }])
      const deliveries = await sql<{ address: string; address_erased_at: Date }[]>`
        select address, address_erased_at from deliveries where reservation_group_id = ${reservationGroupId}
      `
      expect(deliveries).toEqual([{ address: '', address_erased_at: now }])
      expect(await deliveryRepo.eraseAddressesForGroup(tenantId, reservationGroupId, now)).toBe(0)
      await expect(
        sql`update deliveries set address = 'Back again' where reservation_group_id = ${reservationGroupId}`,
      ).rejects.toThrow(/deliveries_address_erasure_check/)
      const links = await sql<{ revoked_at: Date | null }[]>`
        select revoked_at from customer_access_links where customer_id = ${customer.id}
      `
      expect(links.every((link) => link.revoked_at !== null)).toBe(true)

      const second = await run()
      expect(second.erased).toEqual([])
    })

    it('deletes a withdrawn marketing contact 3 years after withdrawal, never an active one (#262)', async () => {
      const repo = createPostgresCustomerIdentityComplianceRepository(sql)
      const marketingRepo = createPostgresMarketingConsentRepository(sql)
      await sql`truncate table marketing_unsubscribe_tokens restart identity`
      const customer = await insertJana(repo, new Date('2029-12-03T00:00:00.000Z'))
      const consentFor = (email: string) =>
        recordCheckoutMarketingConsent(marketingRepo, {
          tenantId,
          customerId: customer.id,
          email,
          consent: true,
          shownVersion: 'v1',
          currentVersion: 'v1',
        })
      await consentFor('jana@example.sk')
      await consentFor('peter@example.sk')
      const token = await issueMarketingUnsubscribeToken(marketingRepo, { tenantId, email: 'jana@example.sk' })
      await withdrawMarketingConsent(marketingRepo, { tenantId, token })
      await sql`update marketing_consent_events set recorded_at = '2027-01-10T08:00:00Z' where tenant_id = ${tenantId}`

      const otherTenant = '22222222-2222-2222-2222-222222222222' as TenantId
      expect(
        await eraseWithdrawnMarketingConsents(marketingRepo, { tenantId: otherTenant, now: new Date('2031-01-01T00:00:00Z') }),
      ).toBe(0)
      expect(await eraseWithdrawnMarketingConsents(marketingRepo, { tenantId, now: new Date('2030-01-10T07:00:00Z') })).toBe(0)
      expect(await eraseWithdrawnMarketingConsents(marketingRepo, { tenantId, now: new Date('2030-01-10T08:00:00Z') })).toBe(1)

      const left = await sql<{ email_normalised: string }[]>`
        select email_normalised from marketing_consent_events where tenant_id = ${tenantId}
      `
      expect(left).toEqual([{ email_normalised: 'peter@example.sk' }])
      const [tokens] = await sql<{ count: number }[]>`
        select count(*)::int as count from marketing_unsubscribe_tokens where email_normalised = 'jana@example.sk'
      `
      expect(tokens!.count).toBe(0)
    })

    it('keeps a contact who consented again after the erasure listed it (no lost update)', async () => {
      const repo = createPostgresCustomerIdentityComplianceRepository(sql)
      const marketingRepo = createPostgresMarketingConsentRepository(sql)
      const customer = await insertJana(repo, new Date('2029-12-03T00:00:00.000Z'))
      const withdrawal = await marketingRepo.insertEvent(tenantId, {
        emailNormalised: 'jana@example.sk',
        customerId: null,
        granted: false,
        consentTextVersion: null,
        source: 'unsubscribe',
      })
      await marketingRepo.insertEvent(tenantId, {
        emailNormalised: 'jana@example.sk',
        customerId: customer.id,
        granted: true,
        consentTextVersion: 'v2',
        source: 'checkout',
      })

      expect(
        await marketingRepo.deleteWithdrawnContact(tenantId, {
          emailNormalised: 'jana@example.sk',
          throughEventId: withdrawal.id,
        }),
      ).toBe(false)
      const [events] = await sql<{ count: number }[]>`
        select count(*)::int as count from marketing_consent_events where email_normalised = 'jana@example.sk'
      `
      expect(events!.count).toBe(2)
    })

    it('never lists another Tenant\'s expired Customers (FR-33)', async () => {
      const repo = createPostgresCustomerIdentityComplianceRepository(sql)
      await insertJana(repo, new Date('2029-12-03T00:00:00.000Z'))
      const otherTenant = '22222222-2222-2222-2222-222222222222' as TenantId

      expect(await repo.listCustomersWithExpiredRetention(otherTenant, new Date('2030-01-01T00:00:00.000Z'))).toEqual([])
      expect(await repo.listCustomersWithExpiredRetention(tenantId, new Date('2030-01-01T00:00:00.000Z'))).toHaveLength(1)
    })
  })
})
