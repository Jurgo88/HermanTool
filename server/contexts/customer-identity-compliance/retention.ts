// Retention & scheduled erasure (D-11, D-36, FR-12, FR-16, W10; issue
// #32). Makes P7 real: personal data with a clock on it, and deletion a
// routine, scheduled operation rather than an incident response.
//
// Two halves:
//   - reanchorRetentionDeadlineForCustomer: D-36's fix for the FR-12/D-11
//     tension Part 5 Finding 2 identified. IdentityEvidence gets a
//     provisional RetentionDeadline at creation
//     (./identity-evidence.ts's computeRetentionDeadline); a rental that
//     never settles (a paid NoShow, a rejected IdentityVerification, an
//     abandoned pickup) keeps that provisional deadline, so it is never
//     held indefinitely (D-36). A rental that DOES settle gets its
//     deadline re-anchored here, from server/contexts/handover-possession/handover-in.ts's
//     completeSettlement, once the deposit is resolved.
//   - eraseExpiredIdentityEvidence: FR-16/W10's "no human triggering it."
//     Called on a schedule by server/api/internal/customer-identity-compliance/erase-expired-evidence.post.ts,
//     the same GitHub-Actions-calls-an-internal-Nitro-route pattern as
//     server/api/internal/reservations/sweep-expired.post.ts (FR-08).
//     Never attributed to an Operator — there is no human decision here
//     at all, unlike D-17/D-09's deliberate refusal to automate (this is
//     the automated case those two explicitly carved out as different).
//
// Both halves use the window D-61 set. Were it ever unset again, both
// refuse (RetentionWindowNotConfiguredError) rather than guess.
//
// The Customer record itself (D-69, IR-07) has its own clock on the same
// shape: 3 years, provisional from creation (./customer.ts), extended at
// Settlement below, erased by eraseExpiredCustomers.
import type { TenantId } from '../_shared'
import { computeRetentionDeadline } from './identity-evidence'
import type { IdentityEvidenceStorageGateway } from './r2-gateway'
import type { CustomerIdentityComplianceRepository } from './repository'
import type { Customer, IdentityEvidence } from './types'

// D-69: the general limitation period (§ 101 Občiansky zákonník).
export const CUSTOMER_RETENTION_YEARS = 3

// Calendar years in UTC, so the deadline is the same day and time three
// years on (29 February rolls to 1 March).
export function computeCustomerRetentionDeadline(from: Date): Date {
  const deadline = new Date(from.getTime())
  deadline.setUTCFullYear(deadline.getUTCFullYear() + CUSTOMER_RETENTION_YEARS)
  return deadline
}

// D-72 (#262): declaring an Asset lost (D-17) ends the rental without a
// Settlement, and the claim for the Asset's value starts then. The
// Customer's clock moves to 3 years after the declaration, never earlier.
// IdentityEvidence is not touched: D-36 re-anchors it at Settlement only.
export async function reanchorCustomerRetentionDeadlineAtLoss(
  repo: CustomerIdentityComplianceRepository,
  params: { tenantId: TenantId; customerId: number; declaredLostAt: Date },
): Promise<Customer | null> {
  const { tenantId, customerId, declaredLostAt } = params
  return repo.extendCustomerRetentionDeadline(tenantId, customerId, computeCustomerRetentionDeadline(declaredLostAt))
}

export async function reanchorRetentionDeadlineForCustomer(
  repo: CustomerIdentityComplianceRepository,
  params: { tenantId: TenantId; customerId: number; settledAt: Date },
): Promise<IdentityEvidence[]> {
  const { tenantId, customerId, settledAt } = params

  // D-69 first: the Customer's own clock does not depend on D-61's window,
  // so an unset evidence window (which throws below) must not skip it.
  await repo.extendCustomerRetentionDeadline(tenantId, customerId, computeCustomerRetentionDeadline(settledAt))

  // Computed before touching the repository, same ordering as
  // requestIdentityEvidenceUpload's own guard: an unconfigured window
  // refuses the whole operation rather than re-anchoring some rows and
  // not others.
  const newDeadline = computeRetentionDeadline(settledAt)

  const evidenceRows = await repo.listIdentityEvidenceForCustomer(tenantId, customerId)
  const reanchored: IdentityEvidence[] = []
  for (const evidence of evidenceRows) {
    const updated = await repo.setIdentityEvidenceRetentionDeadline(tenantId, evidence.id, newDeadline)
    if (updated) reanchored.push(updated)
  }
  return reanchored
}

export async function eraseExpiredIdentityEvidence(
  deps: { repo: CustomerIdentityComplianceRepository; gateway: IdentityEvidenceStorageGateway },
  params: { tenantId: TenantId; now?: Date },
): Promise<IdentityEvidence[]> {
  const { repo, gateway } = deps
  const { tenantId, now = new Date() } = params

  const expired = await repo.listIdentityEvidenceWithExpiredRetention(tenantId, now)
  const erased: IdentityEvidence[] = []
  for (const evidence of expired) {
    // The R2 object is deleted first: if markIdentityEvidenceErased then
    // fails or this candidate is picked up again by a retried run,
    // deleteObject against an already-missing key is a safe no-op
    // (R2/S3 semantics) — the reverse order would risk a row marked
    // erased while the photograph still exists.
    await gateway.deleteObject(evidence.objectKey)
    const updated = await repo.markIdentityEvidenceErased(tenantId, evidence.id, now)
    if (updated) erased.push(updated)
  }
  return erased
}

export interface EraseExpiredCustomersParams {
  tenantId: TenantId
  now?: Date
  // Supplied by the route from Handover & Possession's published
  // interface (this context never imports it, D-02): true while the
  // Customer still holds an Asset — handed out, not handed in, not
  // declared lost. The contract is still running, so its basis
  // (Art. 6(1)(b)) has not ended and the record is kept, whatever the
  // provisional deadline says.
  hasUnresolvedPossession: (customerId: number) => Promise<boolean>
  // Supplied by the route from Notification's published interface: blanks
  // the address each dispatch to this Customer went to.
  eraseNotificationRecipients: (customerId: number) => Promise<void>
  // D-69, #262: the same clock covers the ConditionReport photographs on
  // this Customer's RentalAgreements (Handover & Possession) and the
  // Delivery address of their ReservationGroup (Logistics & Delivery).
  eraseConditionReportPhotos: (customerId: number) => Promise<void>
  eraseDeliveryAddresses: (reservationGroupId: number) => Promise<void>
}

export interface EraseExpiredCustomersResult {
  erased: Customer[]
  heldCustomerIds: number[]
}

// P7, D-69, IR-07: the daily erasure of Customer records whose
// RetentionDeadline has passed. Anonymises, never deletes. Called on a
// schedule by server/api/internal/customer-identity-compliance/erase-expired-customers.post.ts;
// never attributed to an Operator, as eraseExpiredIdentityEvidence.
export async function eraseExpiredCustomers(
  repo: CustomerIdentityComplianceRepository,
  params: EraseExpiredCustomersParams,
): Promise<EraseExpiredCustomersResult> {
  const {
    tenantId,
    now = new Date(),
    hasUnresolvedPossession,
    eraseNotificationRecipients,
    eraseConditionReportPhotos,
    eraseDeliveryAddresses,
  } = params

  const expired = await repo.listCustomersWithExpiredRetention(tenantId, now)
  const erased: Customer[] = []
  const heldCustomerIds: number[] = []
  for (const customer of expired) {
    if (await hasUnresolvedPossession(customer.id)) {
      heldCustomerIds.push(customer.id)
      continue
    }
    // Dependent records first, the Customer row last: if anything below
    // fails, the row is still unerased and the next run retries it. Each
    // step is idempotent. The photographs go first: they are the only
    // step outside the database.
    await eraseConditionReportPhotos(customer.id)
    await eraseDeliveryAddresses(customer.reservationGroupId)
    await eraseNotificationRecipients(customer.id)
    await repo.revokeCustomerAccessLinksForCustomer(tenantId, customer.id, now)
    const updated = await repo.markCustomerErased(tenantId, customer.id, now)
    if (updated) erased.push(updated)
  }
  return { erased, heldCustomerIds }
}
