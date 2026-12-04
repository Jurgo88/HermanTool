// ConditionReport photographs on the Customer's retention clock (P7,
// D-69, D-72; issue #262). D-69 keeps them 3 years after Settlement. A
// Customer belongs to one ReservationGroup, so the Customer's own
// RetentionDeadline is theirs too, and Customer Identity & Compliance's
// daily erasure calls this just before it anonymises the Customer row.
// The route composes the two (D-02); this context never reads the
// Customer's deadline itself.
import type { TenantId } from '../_shared'
import type { ConditionReportStorageGateway } from './r2-gateway'
import type { HandoverPossessionRepository } from './repository'
import type { ConditionReport } from './types'

export interface EraseConditionReportPhotosDeps {
  repo: HandoverPossessionRepository
  gateway: ConditionReportStorageGateway
}

// Deletes every stored photograph on this Customer's RentalAgreements,
// then marks the report. The R2 objects go first, the same order as
// eraseExpiredIdentityEvidence: deleting an already-missing key is a
// no-op, so a retried run is safe, and a report is never marked erased
// while one of its photographs still exists. The row, its keys and its
// confirmation stay as the history of the handover (D-10).
export async function eraseConditionReportPhotosForCustomer(
  deps: EraseConditionReportPhotosDeps,
  params: { tenantId: TenantId; customerId: number; now: Date },
): Promise<ConditionReport[]> {
  const { repo, gateway } = deps
  const { tenantId, customerId, now } = params

  const reports = await repo.listConditionReportsWithStoredPhotosForCustomer(tenantId, customerId)
  const erased: ConditionReport[] = []
  for (const report of reports) {
    for (const objectKey of report.photoObjectKeys) await gateway.deleteObject(objectKey)
    const updated = await repo.markConditionReportPhotosErased(tenantId, report.id, now)
    if (updated) erased.push(updated)
  }
  return erased
}
