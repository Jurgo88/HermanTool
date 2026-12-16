import { z } from 'zod'
import {
  NoShowAlreadyResolvedError,
  NoShowCancelNotAllowedError,
  resolveNoShow,
  todayRentalDay,
} from '../../../../contexts/availability-reservation'
import {
  createAvailabilityReservationDeps,
  translateAvailabilityReservationError,
} from '../../../../utils/availability-reservation-deps'
import { createHandoverPossessionDeps } from '../../../../utils/handover-possession-deps'
import { listUnpaidOnSiteReservationIds } from '../../../../utils/on-site-payment'
import { requireOperator } from '../../../../utils/operator-session'

const bodySchema = z.object({
  outcome: z.enum(['later', 'cancelled']),
  note: z.string().max(500).default(''),
})

// D-92 (owner decision 16 Dec 2026): the Operator resolves a NoShow — the
// Customer will still come ('later'), or did not come and the Reservation
// is cancelled and released ('cancelled', only where nothing was paid).
// Either way it leaves the NoShow lists. This route establishes that the
// Reservation is a NoShow: Confirmed (checked in the domain), started, and
// never handed out (Handover & Possession). Attributed to the signed-in
// Operator (FR-34, D-16); this Tenant only (FR-33).
export default defineEventHandler(async (event) => {
  const operator = await requireOperator(event)
  const raw = getRouterParam(event, 'reservationId')
  const reservationId = Number(raw)
  if (!raw || !Number.isInteger(reservationId) || reservationId <= 0) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid Reservation id.' })
  }
  const body = await readValidatedBody(event, bodySchema.parse)

  const availability = createAvailabilityReservationDeps(event)
  const handover = createHandoverPossessionDeps(event)

  try {
    const tenantId = operator.tenantId
    const reservation = await availability.repo.getReservation(tenantId, reservationId)
    if (!reservation) {
      throw createError({
        statusCode: 404,
        statusMessage: 'Reservation not found.',
        data: { code: 'ReservationNotFoundError' },
      })
    }
    const handedOut = await handover.repo.getRentalAgreementByReservation(tenantId, reservationId)
    if (handedOut || reservation.period.startDay > todayRentalDay()) {
      throw createError({
        statusCode: 409,
        statusMessage: 'This Reservation is not a NoShow.',
        data: { code: 'NotANoShowError' },
      })
    }
    const unpaid = await listUnpaidOnSiteReservationIds(availability.sql, tenantId, [reservationId])

    return await resolveNoShow(availability.repo, {
      tenantId,
      reservationId,
      outcome: body.outcome,
      note: body.note,
      operatorId: operator.id,
      paidOrOnline: !unpaid.has(reservationId),
    })
  } catch (err) {
    if (err instanceof NoShowCancelNotAllowedError || err instanceof NoShowAlreadyResolvedError) {
      throw createError({
        statusCode: 409,
        statusMessage: err.message,
        data: { code: err.constructor.name },
      })
    }
    translateAvailabilityReservationError(err)
  } finally {
    await Promise.all([availability.close(), handover.close()])
  }
})
