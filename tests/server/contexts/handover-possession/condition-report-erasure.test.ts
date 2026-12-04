// ConditionReport photographs on the Customer's clock (P7, D-69, #262).
import { beforeEach, describe, expect, it } from 'vitest'
import type { TenantId } from '../../../../server/contexts/_shared'
import { eraseConditionReportPhotosForCustomer } from '../../../../server/contexts/handover-possession/condition-report-erasure'
import { createFakeAssetRegistryRepository } from '../asset-registry/fake-repository'
import {
  createFakeConditionReportStorageGateway,
  type FakeConditionReportStorageGateway,
} from './fake-conditions-gateway'
import {
  createFakeHandoverPossessionRepository,
  type FakeHandoverPossessionRepository,
} from './fake-repository'

const tenantA = '11111111-1111-1111-1111-111111111111' as TenantId
const tenantB = '22222222-2222-2222-2222-222222222222' as TenantId
const operatorId = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'
const now = new Date('2030-01-01T03:15:00.000Z')

describe('eraseConditionReportPhotosForCustomer (D-69, #262)', () => {
  let repo: FakeHandoverPossessionRepository
  let gateway: FakeConditionReportStorageGateway

  beforeEach(() => {
    repo = createFakeHandoverPossessionRepository(createFakeAssetRegistryRepository())
    gateway = createFakeConditionReportStorageGateway()
  })

  const agreementFor = (customerId: number, tenantId = tenantA) =>
    repo.insertRentalAgreement(tenantId, {
      reservationId: customerId * 10,
      assetId: customerId * 100,
      customerId,
      operatorId,
      termsVersion: 'v1',
      handoverOutAt: new Date('2026-12-01T10:00:00.000Z'),
      handoverOutRecordedAt: new Date('2026-12-01T10:00:00.000Z'),
      handoverOutBackdateReason: null,
    })

  const reportOn = (
    rentalAgreementId: number,
    keys: string[],
    stage: 'handover_out' | 'handover_in',
    tenantId = tenantA,
  ) =>
    repo.insertConditionReport(tenantId, {
      rentalAgreementId,
      stage,
      photoObjectKeys: keys,
      operatorId,
      capturedAt: new Date('2026-12-01T10:00:00.000Z'),
      recordedAt: new Date('2026-12-01T10:00:00.000Z'),
    })

  it("deletes every photograph of the Customer's reports from R2, then marks each report, keeping the row", async () => {
    const agreement = await agreementFor(1)
    await reportOn(agreement.id, ['out-1.jpg', 'out-2.jpg'], 'handover_out')
    await reportOn(agreement.id, ['in-1.jpg'], 'handover_in')

    const erased = await eraseConditionReportPhotosForCustomer(
      { repo, gateway },
      { tenantId: tenantA, customerId: 1, now },
    )

    expect(erased).toHaveLength(2)
    expect(gateway.deletedObjectKeys).toEqual(['out-1.jpg', 'out-2.jpg', 'in-1.jpg'])
    expect(repo.allConditionReports().map((r) => r.photosErasedAt)).toEqual([now, now])
    expect(repo.allConditionReports()[0]!.photoObjectKeys).toEqual(['out-1.jpg', 'out-2.jpg'])
  })

  it("leaves other Customers' and other Tenants' photographs alone (FR-33)", async () => {
    const other = await agreementFor(2)
    await reportOn(other.id, ['other.jpg'], 'handover_out')
    const foreign = await agreementFor(1, tenantB)
    await reportOn(foreign.id, ['foreign.jpg'], 'handover_out', tenantB)

    const erased = await eraseConditionReportPhotosForCustomer(
      { repo, gateway },
      { tenantId: tenantA, customerId: 1, now },
    )

    expect(erased).toEqual([])
    expect(gateway.deletedObjectKeys).toEqual([])
  })

  it('is idempotent: a second run deletes nothing more', async () => {
    const agreement = await agreementFor(1)
    await reportOn(agreement.id, ['out-1.jpg'], 'handover_out')

    await eraseConditionReportPhotosForCustomer(
      { repo, gateway },
      { tenantId: tenantA, customerId: 1, now },
    )
    const second = await eraseConditionReportPhotosForCustomer(
      { repo, gateway },
      { tenantId: tenantA, customerId: 1, now },
    )

    expect(second).toEqual([])
    expect(gateway.deletedObjectKeys).toEqual(['out-1.jpg'])
  })

  it('never marks a report whose photographs could not be deleted', async () => {
    const agreement = await agreementFor(1)
    await reportOn(agreement.id, ['out-1.jpg'], 'handover_out')
    gateway.deleteObject = async () => {
      throw new Error('R2 unreachable')
    }

    await expect(
      eraseConditionReportPhotosForCustomer(
        { repo, gateway },
        { tenantId: tenantA, customerId: 1, now },
      ),
    ).rejects.toThrow('R2 unreachable')
    expect(repo.allConditionReports()[0]!.photosErasedAt).toBeNull()
  })
})
