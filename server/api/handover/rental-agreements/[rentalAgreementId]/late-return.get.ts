import { createAvailabilityReservationDeps } from '../../../../utils/availability-reservation-deps'
import { createCatalogDeps } from '../../../../utils/catalog-deps'
import {
  createHandoverPossessionDeps,
  getRentalAgreementIdParam,
  translateHandoverPossessionError,
} from '../../../../utils/handover-possession-deps'
import { getLateReturnStatus } from '../../../../utils/late-return'
import { requireOperator } from '../../../../utils/operator-session'

// S-10 Settlement (D-67, D-77; #289): whether the hourly Reservation came
// back late, the surcharge the server computes, and its attestation.
export default defineEventHandler(async (event) => {
  const operator = await requireOperator(event)
  const rentalAgreementId = getRentalAgreementIdParam(event)
  const handover = createHandoverPossessionDeps(event)
  const availability = createAvailabilityReservationDeps(event)
  const catalog = createCatalogDeps(event)
  try {
    const { due, current } = await getLateReturnStatus(
      {
        handoverRepo: handover.repo,
        lateReturnRepo: handover.lateReturnRepo,
        availabilityRepo: availability.repo,
        catalogRepo: catalog.repo,
      },
      { tenantId: operator.tenantId, rentalAgreementId },
    )
    return {
      due,
      current: current
        ? {
            id: current.id,
            amount: current.amount,
            method: current.method,
            attestedAt: current.attestedAt,
            corrected: current.supersedesId !== null,
          }
        : null,
    }
  } catch (err) {
    translateHandoverPossessionError(err)
  } finally {
    await Promise.all([handover.close(), availability.close(), catalog.close()])
  }
})
