import { beforeEach, describe, expect, it } from 'vitest'
import type { TenantId } from '../../../../server/contexts/_shared'
import { createCustomer } from '../../../../server/contexts/customer-identity-compliance/customer'
import {
  computeCustomerRetentionDeadline,
  eraseExpiredCustomers,
  eraseExpiredIdentityEvidence,
  reanchorRetentionDeadlineForCustomer,
} from '../../../../server/contexts/customer-identity-compliance/retention'
import { createFakeIdentityEvidenceStorageGateway, type FakeIdentityEvidenceStorageGateway } from './fake-gateway'
import {
  createFakeCustomerIdentityComplianceRepository,
  type FakeCustomerIdentityComplianceRepository,
} from './fake-repository'

const tenantA = '11111111-1111-1111-1111-111111111111' as TenantId

describe('reanchorRetentionDeadlineForCustomer (D-36)', () => {
  let repo: FakeCustomerIdentityComplianceRepository
  let customerId: number

  beforeEach(async () => {
    repo = createFakeCustomerIdentityComplianceRepository()
    const customer = await createCustomer(repo, {
      tenantId: tenantA,
      reservationGroupId: 1,
      name: 'Jana Nováková',
      email: 'jana@example.sk',
      phone: '+421900000000',
    })
    customerId = customer.id
  })

  it('moves every IdentityEvidence deadline of the Customer to 365 days after Settlement (D-61)', async () => {
    for (const objectKey of ['obj-1', 'obj-2']) {
      await repo.insertIdentityEvidence(tenantA, {
        customerId,
        objectKey,
        retentionDeadline: new Date(Date.now() + 86_400_000),
      })
    }
    const settledAt = new Date('2026-10-20T10:00:00.000Z')
    const expected = new Date(settledAt.getTime() + 365 * 86_400_000)

    const reanchored = await reanchorRetentionDeadlineForCustomer(repo, { tenantId: tenantA, customerId, settledAt })

    expect(reanchored).toHaveLength(2)
    expect(repo.allIdentityEvidence().map((evidence) => evidence.retentionDeadline)).toEqual([expected, expected])
  })

  it('is a no-op for a Customer with no IdentityEvidence', async () => {
    await expect(
      reanchorRetentionDeadlineForCustomer(repo, { tenantId: tenantA, customerId, settledAt: new Date() }),
    ).resolves.toEqual([])
  })
})

describe('eraseExpiredIdentityEvidence (FR-16, W10)', () => {
  let repo: FakeCustomerIdentityComplianceRepository
  let gateway: FakeIdentityEvidenceStorageGateway
  let customerId: number

  beforeEach(async () => {
    repo = createFakeCustomerIdentityComplianceRepository()
    gateway = createFakeIdentityEvidenceStorageGateway()
    const customer = await createCustomer(repo, {
      tenantId: tenantA,
      reservationGroupId: 1,
      name: 'Jana Nováková',
      email: 'jana@example.sk',
      phone: '+421900000000',
    })
    customerId = customer.id
  })

  it('erases IdentityEvidence whose RetentionDeadline has passed, deletes the R2 object, and records the erasure', async () => {
    const evidence = await repo.insertIdentityEvidence(tenantA, {
      customerId,
      objectKey: 'obj-expired',
      retentionDeadline: new Date('2026-01-01T00:00:00.000Z'),
    })

    const erased = await eraseExpiredIdentityEvidence(
      { repo, gateway },
      { tenantId: tenantA, now: new Date('2026-02-01T00:00:00.000Z') },
    )

    expect(erased).toHaveLength(1)
    expect(erased[0]!.id).toBe(evidence.id)
    expect(erased[0]!.erasedAt).not.toBeNull()
    expect(gateway.deletedObjectKeys).toEqual(['obj-expired'])
  })

  it('leaves IdentityEvidence whose RetentionDeadline has not arrived yet untouched', async () => {
    await repo.insertIdentityEvidence(tenantA, {
      customerId,
      objectKey: 'obj-future',
      retentionDeadline: new Date('2026-06-01T00:00:00.000Z'),
    })

    const erased = await eraseExpiredIdentityEvidence(
      { repo, gateway },
      { tenantId: tenantA, now: new Date('2026-02-01T00:00:00.000Z') },
    )

    expect(erased).toHaveLength(0)
    expect(gateway.deletedObjectKeys).toHaveLength(0)
  })

  it('is idempotent — a second run finds nothing left to erase', async () => {
    await repo.insertIdentityEvidence(tenantA, {
      customerId,
      objectKey: 'obj-expired',
      retentionDeadline: new Date('2026-01-01T00:00:00.000Z'),
    })
    const now = new Date('2026-02-01T00:00:00.000Z')

    await eraseExpiredIdentityEvidence({ repo, gateway }, { tenantId: tenantA, now })
    const second = await eraseExpiredIdentityEvidence({ repo, gateway }, { tenantId: tenantA, now })

    expect(second).toHaveLength(0)
    expect(gateway.deletedObjectKeys).toHaveLength(1) // not called again
  })

  it('never erases across Tenants', async () => {
    await repo.insertIdentityEvidence(tenantA, {
      customerId,
      objectKey: 'obj-expired',
      retentionDeadline: new Date('2026-01-01T00:00:00.000Z'),
    })

    const otherTenant = '22222222-2222-2222-2222-222222222222' as TenantId
    const erased = await eraseExpiredIdentityEvidence(
      { repo, gateway },
      { tenantId: otherTenant, now: new Date('2026-02-01T00:00:00.000Z') },
    )

    expect(erased).toHaveLength(0)
    expect(gateway.deletedObjectKeys).toHaveLength(0)
  })
})

// P7, D-69, IR-07 (#75): the Customer record's own clock.
describe('Customer RetentionDeadline (D-69)', () => {
  let repo: FakeCustomerIdentityComplianceRepository

  beforeEach(() => {
    repo = createFakeCustomerIdentityComplianceRepository()
  })

  const createJana = (now: Date, reservationGroupId = 1) =>
    createCustomer(repo, {
      tenantId: tenantA,
      reservationGroupId,
      name: 'Jana Nováková',
      email: 'jana@example.sk',
      phone: '+421900000000',
      now,
    })

  it('is three calendar years on, in UTC — 29 February rolls to 1 March', () => {
    expect(computeCustomerRetentionDeadline(new Date('2026-12-03T10:15:00.000Z'))).toEqual(
      new Date('2029-12-03T10:15:00.000Z'),
    )
    expect(computeCustomerRetentionDeadline(new Date('2028-02-29T12:00:00.000Z'))).toEqual(
      new Date('2031-03-01T12:00:00.000Z'),
    )
  })

  it('is set provisionally when the Customer is created, so no record exists without a clock (P7)', async () => {
    const customer = await createJana(new Date('2026-12-03T10:00:00.000Z'))

    expect(customer.retentionDeadline).toEqual(new Date('2029-12-03T10:00:00.000Z'))
    expect(customer.erasedAt).toBeNull()
  })

  it('is re-anchored to three years after Settlement (D-69, as D-36)', async () => {
    const customer = await createJana(new Date('2026-12-03T10:00:00.000Z'))

    await reanchorRetentionDeadlineForCustomer(repo, {
      tenantId: tenantA,
      customerId: customer.id,
      settledAt: new Date('2026-12-10T16:00:00.000Z'),
    })

    expect(repo.allCustomers()[0]!.retentionDeadline).toEqual(new Date('2029-12-10T16:00:00.000Z'))
  })

  it('is never moved earlier by a later re-anchor with an earlier Settlement time', async () => {
    const customer = await createJana(new Date('2026-12-03T10:00:00.000Z'))
    const reanchor = (settledAt: string) =>
      reanchorRetentionDeadlineForCustomer(repo, {
        tenantId: tenantA,
        customerId: customer.id,
        settledAt: new Date(settledAt),
      })

    await reanchor('2026-12-20T16:00:00.000Z')
    await reanchor('2026-12-10T16:00:00.000Z')

    expect(repo.allCustomers()[0]!.retentionDeadline).toEqual(new Date('2029-12-20T16:00:00.000Z'))
  })
})

describe('eraseExpiredCustomers (P7, D-69, IR-07)', () => {
  let repo: FakeCustomerIdentityComplianceRepository
  let notificationErasures: number[]
  let steps: string[]
  const now = new Date('2030-01-01T03:15:00.000Z')

  beforeEach(() => {
    repo = createFakeCustomerIdentityComplianceRepository()
    notificationErasures = []
    steps = []
  })

  const createCustomerAt = (createdAt: string, reservationGroupId: number, tenantId = tenantA) =>
    createCustomer(repo, {
      tenantId,
      reservationGroupId,
      name: 'Jana Nováková',
      email: 'jana@example.sk',
      phone: '+421900000000',
      now: new Date(createdAt),
    })

  const run = (options: { tenantId?: TenantId; holding?: number[] } = {}) =>
    eraseExpiredCustomers(repo, {
      tenantId: options.tenantId ?? tenantA,
      now,
      hasUnresolvedPossession: async (customerId) => (options.holding ?? []).includes(customerId),
      eraseConditionReportPhotos: async (customerId) => {
        steps.push(`photos:${customerId}`)
      },
      eraseDeliveryAddresses: async (reservationGroupId) => {
        steps.push(`delivery:${reservationGroupId}`)
      },
      eraseNotificationRecipients: async (customerId) => {
        notificationErasures.push(customerId)
        steps.push(`notifications:${customerId}`)
      },
    })

  it('anonymises a Customer whose deadline has passed, and records when', async () => {
    const customer = await createCustomerAt('2026-12-01T10:00:00.000Z', 1)

    const { erased, heldCustomerIds } = await run()

    expect(erased.map((c) => c.id)).toEqual([customer.id])
    expect(heldCustomerIds).toEqual([])
    expect(repo.allCustomers()[0]).toMatchObject({ name: '', email: '', phone: '', erasedAt: now })
  })

  it('blanks the Notification addresses and revokes the self-service link of the erased Customer', async () => {
    const customer = await createCustomerAt('2026-12-01T10:00:00.000Z', 1)
    await repo.insertCustomerAccessLink(tenantA, {
      customerId: customer.id,
      tokenHash: 'hash',
      expiresAt: new Date('2027-01-01T00:00:00.000Z'),
    })

    await run()

    expect(notificationErasures).toEqual([customer.id])
    expect(repo.allCustomerAccessLinks()[0]!.revokedAt).toEqual(now)
  })

  it('erases the ConditionReport photographs and the Delivery address on the same clock, before the row (D-69, #262)', async () => {
    const customer = await createCustomerAt('2026-12-01T10:00:00.000Z', 7)

    await run()

    expect(steps).toEqual([`photos:${customer.id}`, 'delivery:7', `notifications:${customer.id}`])
  })

  it('keeps the photographs and the Delivery address of a Customer who still holds an Asset', async () => {
    const customer = await createCustomerAt('2026-12-01T10:00:00.000Z', 7)

    await run({ holding: [customer.id] })

    expect(steps).toEqual([])
  })

  it('leaves the Customer row unerased when a dependent step fails, so the next run retries it', async () => {
    await createCustomerAt('2026-12-01T10:00:00.000Z', 7)

    await expect(
      eraseExpiredCustomers(repo, {
        tenantId: tenantA,
        now,
        hasUnresolvedPossession: async () => false,
        eraseConditionReportPhotos: async () => {
          throw new Error('R2 unreachable')
        },
        eraseDeliveryAddresses: async () => {},
        eraseNotificationRecipients: async () => {},
      }),
    ).rejects.toThrow('R2 unreachable')

    expect(repo.allCustomers()[0]!.erasedAt).toBeNull()
  })

  it('keeps a Customer whose deadline has not arrived', async () => {
    await createCustomerAt('2027-06-01T10:00:00.000Z', 1)

    const { erased } = await run()

    expect(erased).toEqual([])
    expect(repo.allCustomers()[0]!.erasedAt).toBeNull()
    expect(notificationErasures).toEqual([])
  })

  it('keeps a Customer who still holds an Asset, whatever the provisional deadline says', async () => {
    const customer = await createCustomerAt('2026-12-01T10:00:00.000Z', 1)

    const { erased, heldCustomerIds } = await run({ holding: [customer.id] })

    expect(erased).toEqual([])
    expect(heldCustomerIds).toEqual([customer.id])
    expect(repo.allCustomers()[0]!.email).toBe('jana@example.sk')
    expect(notificationErasures).toEqual([])
  })

  it('is idempotent — a second run erases nothing more', async () => {
    await createCustomerAt('2026-12-01T10:00:00.000Z', 1)

    await run()
    const second = await run()

    expect(second.erased).toEqual([])
    expect(notificationErasures).toHaveLength(1)
  })

  it('never erases across Tenants (FR-33)', async () => {
    const otherTenant = '22222222-2222-2222-2222-222222222222' as TenantId
    await createCustomerAt('2026-12-01T10:00:00.000Z', 1, otherTenant)

    const { erased } = await run({ tenantId: tenantA })

    expect(erased).toEqual([])
    expect(repo.allCustomers()[0]!.erasedAt).toBeNull()
  })
})
