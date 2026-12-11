import { z } from 'zod'
import { markAssetReturnedToPool } from '../../../../contexts/handover-possession'
import { createAvailabilityReservationDeps } from '../../../../utils/availability-reservation-deps'
import {
  createHandoverPossessionDeps,
  getRentalAgreementIdParam,
  translateHandoverPossessionError,
} from '../../../../utils/handover-possession-deps'
import { InvalidPinError, verifyOperatorPin } from '../../../../utils/operator-pin'
import { createOperatorsDeps } from '../../../../utils/operators-deps'
import { requireOperator } from '../../../../utils/operator-session'

const bodySchema = z.object({
  // D-81 (#243), F8/FR-36: resolves WHICH Operator inspected the Asset and
  // put it back on offer — on a shared counter phone, not whoever signed in
  // that morning. See server/utils/operator-pin.ts.
  pin: z.string().min(1),
})

// D-09: "the RentalPeriod's final day is consumed and the Asset rejoins
// the pool on X+1." An explicit Operator action — the Asset stays
// UnderInspection, refused from returning to the pool, until that day
// arrives, regardless of when Settlement completed. Composes
// Availability & Reservation's published interface here (D-02) to read
// the Reservation's RentalPeriod; Handover & Possession's own domain
// module never imports it for this — see
// server/contexts/handover-possession/handover-in.ts's module doc.
// D-81 (#243): PIN-resolved, like the other attestations FR-36 lists.
export default defineEventHandler(async (event) => {
  const operator = await requireOperator(event)
  const rentalAgreementId = getRentalAgreementIdParam(event)
  const body = await readValidatedBody(event, bodySchema.parse)

  const handover = createHandoverPossessionDeps(event)
  const availability = createAvailabilityReservationDeps(event)
  const operators = createOperatorsDeps(event)

  try {
    const releasingOperator = await verifyOperatorPin(operators.repo, operator.tenantId, body.pin)
    return await markAssetReturnedToPool(
      { repo: handover.repo, assetRegistryRepo: handover.assetRegistryRepo, availabilityRepo: availability.repo },
      { tenantId: operator.tenantId, rentalAgreementId, operatorId: releasingOperator.id },
    )
  } catch (err) {
    if (err instanceof InvalidPinError) {
      throw createError({ statusCode: 401, statusMessage: err.message, data: { code: err.constructor.name } })
    }
    translateHandoverPossessionError(err)
  } finally {
    await Promise.all([handover.close(), availability.close(), operators.close()])
  }
})
