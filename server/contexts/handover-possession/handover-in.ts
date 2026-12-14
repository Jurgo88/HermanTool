// HandoverIn & Settlement [MVP · CORE] (D-09, D-10, FR-19, FR-20, FR-21,
// FR-24, W5, W8; issues #24, #25). Closes the Possession opened by
// ./handover-out.ts, resolves the deposit, and returns the Asset to the
// pool — but not before D-09's day-after rule allows it.
//
// Composes Asset Registry's and Availability & Reservation's published
// interfaces directly (permitted — this context is downstream of both,
// see ./index.ts). Never imports Customer Identity & Compliance for the
// retention-clock reaction (FR-23, D-06): SettlementCompleted is
// recorded as a timestamp on the RentalAgreement, not dispatched as a
// message — there is no second consumer yet (D-19), and #32 (not built)
// is expected to read this field directly when it exists.
//
// `params.backdate` on performHandoverIn (D-10, FR-24, Finding 9) is the
// "return went unscanned" repair — the mirror of ./handover-out.ts's own
// backdate parameter. The Operator still scans the tag now; the
// RentalAgreement's handoverInAt and its HandoverIn-stage ConditionReport
// both carry the backdated occurred-at instead of real-time now().
// completeSettlement/markAssetReturnedToPool have no backdate parameter —
// only HandoverOut and HandoverIn are the two named repairs (Finding 9).
import { randomUUID } from 'node:crypto'
import { markAssetRentable, type AssetRegistryRepository } from '../asset-registry'
import { isIntraDay, type AvailabilityReservationRepository } from '../availability-reservation'
import {
  reanchorRetentionDeadlineForCustomer,
  RetentionWindowNotConfiguredError,
  type CustomerIdentityComplianceRepository,
} from '../customer-identity-compliance'
import type { MonetaryAmount, TenantId } from '../_shared'
import type { ConditionReportStorageGateway } from './r2-gateway'
import { resolveScanEvent } from './scan-resolution'
import type { HandoverPossessionRepository } from './repository'
import {
  AssetNotYetReturnableError,
  BackdateInFutureError,
  BackdateReasonRequiredError,
  DeductionReasonRequiredError,
  DeductionRequiresPairedConditionReportsError,
  DepositReturnExceedsTakenError,
  EmptyConditionReportError,
  NoOpenRentalAgreementError,
  RentalAgreementAlreadySettledError,
  RentalAgreementNotFoundError,
  RentalAgreementNotHandedInError,
  SettlementNotCompleteError,
  UnexpectedScanResolutionError,
  type AttestationBackdate,
  type ConditionReport,
  type DepositReturned,
  type RentalAgreement,
} from './types'

// A-05-style day arithmetic, reimplemented locally rather than importing
// Availability & Reservation's private rental-period.ts helpers (not
// part of its published interface) — this context only needs "add one
// day to a YYYY-MM-DD string", not the rest of RentalPeriod's machinery.
function addOneDay(day: string): string {
  const date = new Date(`${day}T00:00:00.000Z`)
  date.setUTCDate(date.getUTCDate() + 1)
  return date.toISOString().slice(0, 10)
}

function formatDay(date: Date): string {
  return date.toISOString().slice(0, 10)
}

export interface PerformHandoverInDeps {
  repo: HandoverPossessionRepository
  conditionsGateway: ConditionReportStorageGateway
}

export interface PerformHandoverInParams {
  tenantId: TenantId
  tagCode: string
  operatorId: string
  conditionPhotoContentTypes: string[]
  backdate?: AttestationBackdate
}

export interface PerformHandoverInResult {
  rentalAgreement: RentalAgreement
  conditionReport: ConditionReport
  conditionPhotoUploadUrls: string[]
  // S-12 (FR-21, #341): the deposit recorded at HandoverOut, so Settlement
  // shows what was taken and what to hand back instead of an empty field.
  depositTaken: MonetaryAmount
}

// W5: "the Operator scans; the domain resolves the ScanEvent to
// HandoverIn and Possession closes. The Asset moves to UnderInspection."
// D-04/D-13 make the open RentalAgreement lookup unambiguous — an Asset
// holds at most one at a time.
export async function performHandoverIn(
  deps: PerformHandoverInDeps,
  params: PerformHandoverInParams,
): Promise<PerformHandoverInResult> {
  const { repo, conditionsGateway } = deps
  const { tenantId, tagCode, operatorId, conditionPhotoContentTypes, backdate } = params

  if (conditionPhotoContentTypes.length === 0) throw new EmptyConditionReportError()
  if (backdate && !backdate.reason.trim()) throw new BackdateReasonRequiredError('handover_in')

  const recordedAt = new Date()
  if (backdate && backdate.occurredAt.getTime() > recordedAt.getTime()) {
    throw new BackdateInFutureError('handover_in')
  }
  const occurredAt = backdate?.occurredAt ?? recordedAt
  const backdateReason = backdate?.reason ?? null

  const photoObjectKeys = conditionPhotoContentTypes.map(() => `${tenantId}/handover-in/${randomUUID()}`)
  const uploads = await Promise.all(
    photoObjectKeys.map((objectKey, i) => conditionsGateway.generateUploadUrl(objectKey, conditionPhotoContentTypes[i]!)),
  )

  return repo.transaction(async (trx, assetRegistryRepo) => {
    const resolution = await resolveScanEvent(trx, assetRegistryRepo, { tenantId, tagCode, operatorId })
    if (resolution.kind !== 'handover_in') {
      throw new UnexpectedScanResolutionError(resolution.asset.id, resolution.kind)
    }
    const asset = resolution.asset

    const agreement = await trx.getOpenRentalAgreementForAsset(tenantId, asset.id)
    if (!agreement) throw new NoOpenRentalAgreementError(asset.id)

    const updated = await trx.setHandoverInAt(tenantId, agreement.id, {
      handoverInAt: occurredAt,
      handoverInRecordedAt: recordedAt,
      handoverInBackdateReason: backdateReason,
    })
    // Guard miss is unreachable in practice (resolveScanEvent already
    // proved the Asset was InPossession, and only one open Agreement can
    // exist per Asset) — kept as a checked invariant, not a silent `!`.
    if (!updated) throw new NoOpenRentalAgreementError(asset.id)

    const conditionReport = await trx.insertConditionReport(tenantId, {
      rentalAgreementId: agreement.id,
      stage: 'handover_in',
      photoObjectKeys,
      operatorId,
      capturedAt: occurredAt,
      recordedAt,
    })

    await assetRegistryRepo.updateAssetStatus(tenantId, asset.id, {
      status: 'under_inspection',
      operatorId,
      reason: null,
    })
    await assetRegistryRepo.insertStatusEvent(tenantId, {
      assetId: asset.id,
      fromStatus: asset.status,
      toStatus: 'under_inspection',
      reason: null,
      operatorId,
    })

    // Unreachable via HandoverOut, which records the deposit in the same
    // transaction as the RentalAgreement — kept as a checked invariant.
    const depositTaken = await trx.getDepositTakenForAgreement(tenantId, agreement.id)
    if (!depositTaken) throw new RentalAgreementNotFoundError(agreement.id)

    return {
      rentalAgreement: updated,
      conditionReport,
      conditionPhotoUploadUrls: uploads.map((u) => u.uploadUrl),
      depositTaken: depositTaken.amount,
    }
  })
}

export interface CompleteSettlementDeps {
  repo: HandoverPossessionRepository
  identityRepo: CustomerIdentityComplianceRepository
}

export interface CompleteSettlementParams {
  tenantId: TenantId
  rentalAgreementId: number
  operatorId: string
  returnedAmount: MonetaryAmount
  deductionReason?: string
}

export interface CompleteSettlementResult {
  rentalAgreement: RentalAgreement
  depositReturned: DepositReturned
}

// FR-20/P1 corollary, FR-21, W8: resolves the deposit. Deliberately
// independent of the Asset's own status — Settlement can complete the
// same day the Asset came back; D-09's pool-return rule is
// markAssetReturnedToPool's concern, not this one's. No backdate
// parameter here (Finding 9): only HandoverOut and HandoverIn are the
// two named repairs — Settlement's occurred-at and recorded-at are
// always equal for now.
export async function completeSettlement(
  deps: CompleteSettlementDeps,
  params: CompleteSettlementParams,
): Promise<CompleteSettlementResult> {
  const { repo, identityRepo } = deps
  const { tenantId, rentalAgreementId, operatorId, returnedAmount, deductionReason } = params

  const agreement = await repo.getRentalAgreement(tenantId, rentalAgreementId)
  if (!agreement) throw new RentalAgreementNotFoundError(rentalAgreementId)
  if (!agreement.handoverInAt) throw new RentalAgreementNotHandedInError(rentalAgreementId)
  if (agreement.settlementCompletedAt) throw new RentalAgreementAlreadySettledError(rentalAgreementId)

  const depositTaken = await repo.getDepositTakenForAgreement(tenantId, rentalAgreementId)
  if (!depositTaken) throw new RentalAgreementNotFoundError(rentalAgreementId)
  if (returnedAmount.amount > depositTaken.amount.amount) {
    throw new DepositReturnExceedsTakenError(rentalAgreementId)
  }

  const isDeduction = returnedAmount.amount < depositTaken.amount.amount
  if (isDeduction) {
    if (!deductionReason?.trim()) throw new DeductionReasonRequiredError()

    // D-40: a ConditionReport row counts here only once CONFIRMED — its
    // mere existence names object keys that may never have been
    // uploaded. A deduction passing FR-20 against two unconfirmed rows
    // would manufacture confidence at exactly the moment a dispute needs
    // the opposite (Part 4 §16.2's own framing for D-40).
    const conditionReports = await repo.listConditionReportsForAgreement(tenantId, rentalAgreementId)
    const hasHandoverOutReport = conditionReports.some((r) => r.stage === 'handover_out' && r.confirmedAt !== null)
    const hasHandoverInReport = conditionReports.some((r) => r.stage === 'handover_in' && r.confirmedAt !== null)
    if (!hasHandoverOutReport || !hasHandoverInReport) {
      throw new DeductionRequiresPairedConditionReportsError(rentalAgreementId)
    }
  }

  const now = new Date()
  const depositReturned = await repo.insertDepositReturned(tenantId, {
    rentalAgreementId,
    amount: returnedAmount,
    deductionReason: isDeduction ? deductionReason!.trim() : null,
    operatorId,
    returnedAt: now,
    recordedAt: now,
  })

  const settled = await repo.setSettlementCompletedAt(tenantId, rentalAgreementId, now)
  if (!settled) throw new RentalAgreementAlreadySettledError(rentalAgreementId)

  // D-36: SettlementCompleted re-anchors this Customer's IdentityEvidence
  // deadline(s) from their provisional (creation-time) value. Must NOT
  // fail Settlement itself — the deposit is already resolved and
  // recorded above, so an unset window (RetentionWindowNotConfiguredError)
  // is not surfaced as a failed Settlement. Any OTHER error still propagates.
  try {
    await reanchorRetentionDeadlineForCustomer(identityRepo, {
      tenantId,
      customerId: agreement.customerId,
      settledAt: now,
    })
  } catch (err) {
    if (!(err instanceof RetentionWindowNotConfiguredError)) throw err
  }

  return { rentalAgreement: settled, depositReturned }
}

export interface MarkAssetReturnedToPoolDeps {
  repo: HandoverPossessionRepository
  assetRegistryRepo: AssetRegistryRepository
  availabilityRepo: AvailabilityReservationRepository
}

// D-09: "the RentalPeriod's final day is consumed and the Asset rejoins
// the pool on X+1." An explicit Operator action, gated by a refusal
// rather than driven by a scheduled process (mirrors D-17's Overdue
// handling: the system refuses or notices, a human acts — no
// automation, no fake system identity attesting an Asset status
// change). Delegates the actual status transition to Asset Registry's
// own markAssetRentable (already validates not-Retired and has-an-
// active-tag) rather than duplicating that logic here.
export async function markAssetReturnedToPool(
  deps: MarkAssetReturnedToPoolDeps,
  params: { tenantId: TenantId; rentalAgreementId: number; operatorId: string; today?: Date },
): Promise<RentalAgreement> {
  const { repo, assetRegistryRepo, availabilityRepo } = deps
  const { tenantId, rentalAgreementId, operatorId, today = new Date() } = params

  const agreement = await repo.getRentalAgreement(tenantId, rentalAgreementId)
  if (!agreement) throw new RentalAgreementNotFoundError(rentalAgreementId)
  if (!agreement.settlementCompletedAt) throw new SettlementNotCompleteError(rentalAgreementId)

  const reservation = await availabilityRepo.getReservation(tenantId, agreement.reservationId)
  // Unreachable via FK integrity — kept as a checked invariant.
  if (!reservation) throw new RentalAgreementNotFoundError(rentalAgreementId)

  // D-67 supersedes D-09 for hourly Reservations: the slot holds already
  // keep the buffer after the reserved end, so the Asset rejoins the pool
  // once it is settled, the same day — another hourly rental may follow.
  if (!isIntraDay(reservation.period)) {
    const readyDay = addOneDay(reservation.period.endDay)
    if (formatDay(today) < readyDay) throw new AssetNotYetReturnableError(agreement.assetId, readyDay)
  }

  await markAssetRentable(assetRegistryRepo, { tenantId, assetId: agreement.assetId, operatorId })

  const updated = await repo.markReturnedToPool(tenantId, rentalAgreementId, today)
  if (!updated) throw new RentalAgreementNotFoundError(rentalAgreementId)
  return updated
}
