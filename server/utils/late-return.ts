// The late-return surcharge of a RentalAgreement (D-67, D-77; #289),
// composed at the root: Handover & Possession's RentalAgreement and
// lateness rule, Availability & Reservation's Reservation, and Catalog's
// rates (Handover & Possession never imports Catalog, D-02).
import type { AvailabilityReservationRepository } from '../contexts/availability-reservation'
import type { CatalogRepository } from '../contexts/catalog'
import {
  RentalAgreementNotFoundError,
  currentLateReturnSurchargePayment,
  lateReturnOf,
  type HandoverPossessionRepository,
  type LateReturn,
  type LateReturnSurchargePayment,
  type LateReturnSurchargeRepository,
} from '../contexts/handover-possession'
import type { TenantId } from '../contexts/_shared'

export interface LateReturnStatus {
  // Null when not handed back yet, not late, or a day Reservation.
  due: LateReturn | null
  current: LateReturnSurchargePayment | null
}

export async function getLateReturnStatus(
  deps: {
    handoverRepo: HandoverPossessionRepository
    lateReturnRepo: LateReturnSurchargeRepository
    availabilityRepo: AvailabilityReservationRepository
    catalogRepo: CatalogRepository
  },
  params: { tenantId: TenantId; rentalAgreementId: number },
): Promise<LateReturnStatus> {
  const { tenantId, rentalAgreementId } = params
  const agreement = await deps.handoverRepo.getRentalAgreement(tenantId, rentalAgreementId)
  if (!agreement) throw new RentalAgreementNotFoundError(rentalAgreementId)
  const current = currentLateReturnSurchargePayment(
    await deps.lateReturnRepo.listLateReturnSurchargePayments(tenantId, rentalAgreementId),
  )
  if (!agreement.handoverInAt) return { due: null, current }
  const reservation = await deps.availabilityRepo.getReservation(tenantId, agreement.reservationId)
  const assetType = reservation
    ? await deps.catalogRepo.getAssetType(tenantId, reservation.assetTypeId)
    : null
  if (!reservation || !assetType) return { due: null, current }
  const due = lateReturnOf({
    period: reservation.period,
    returnedAt: agreement.handoverInAt,
    dayRate: assetType.dayRate,
    hourlyRate: assetType.hourlyRate,
  })
  return { due, current }
}
