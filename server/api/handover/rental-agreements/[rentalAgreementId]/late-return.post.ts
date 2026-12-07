import { z } from 'zod'
import { attestLateReturnSurcharge } from '../../../../contexts/handover-possession'
import { createAvailabilityReservationDeps } from '../../../../utils/availability-reservation-deps'
import { createCatalogDeps } from '../../../../utils/catalog-deps'
import {
  createHandoverPossessionDeps,
  getRentalAgreementIdParam,
  translateHandoverPossessionError,
} from '../../../../utils/handover-possession-deps'
import { getLateReturnStatus } from '../../../../utils/late-return'
import { InvalidPinError, verifyOperatorPin } from '../../../../utils/operator-pin'
import { createOperatorsDeps } from '../../../../utils/operators-deps'
import { requireOperator } from '../../../../utils/operator-session'

// No amount field: the server computes the surcharge (D-67, D-25).
const bodySchema = z.object({
  method: z.enum(['cash', 'card_terminal', 'qr']),
  // F8/D-22/D-48/FR-36: the PIN resolves WHICH Operator attests.
  pin: z.string().min(1),
  // P1: a correction supersedes the attestation in force, with a reason.
  correction: z
    .object({ supersedesId: z.number().int().positive(), reason: z.string() })
    .optional(),
})

// S-10 (D-67, D-77, D-65, FR-34; #289): the Operator attests the late-return
// surcharge was received through the Tenant's eKasa. PIN-gated (D-48).
export default defineEventHandler(async (event) => {
  const operator = await requireOperator(event)
  const rentalAgreementId = getRentalAgreementIdParam(event)
  const body = await readValidatedBody(event, bodySchema.parse)
  const handover = createHandoverPossessionDeps(event)
  const availability = createAvailabilityReservationDeps(event)
  const catalog = createCatalogDeps(event)
  const operators = createOperatorsDeps(event)
  try {
    const attestingOperator = await verifyOperatorPin(operators.repo, operator.tenantId, body.pin)
    const { due } = await getLateReturnStatus(
      {
        handoverRepo: handover.repo,
        lateReturnRepo: handover.lateReturnRepo,
        availabilityRepo: availability.repo,
        catalogRepo: catalog.repo,
      },
      { tenantId: operator.tenantId, rentalAgreementId },
    )
    const attested = await attestLateReturnSurcharge(handover.lateReturnRepo, {
      tenantId: operator.tenantId,
      rentalAgreementId,
      due,
      method: body.method,
      operatorId: attestingOperator.id,
      correction: body.correction,
    })
    return {
      id: attested.id,
      amount: attested.amount,
      method: attested.method,
      attestedAt: attested.attestedAt,
    }
  } catch (err) {
    if (err instanceof InvalidPinError) {
      throw createError({
        statusCode: 401,
        statusMessage: err.message,
        data: { code: err.constructor.name },
      })
    }
    translateHandoverPossessionError(err)
  } finally {
    await Promise.all([handover.close(), availability.close(), catalog.close(), operators.close()])
  }
})
