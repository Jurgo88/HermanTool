import { z } from 'zod'
import { getSharedDatabaseClient } from '../../../../utils/db'
import { requireOperator } from '../../../../utils/operator-session'
import {
  recordStatisticsExclusion,
  ReservationGroupNotFoundError,
} from '../../../../utils/statistics-exclusion'

const bodySchema = z.object({
  excluded: z.boolean(),
  note: z.string().max(500).default(''),
})

// D-94: keep a ReservationGroup out of S-25 Štatistiky, or put it back.
// The group itself is untouched. Attributed to the signed-in Operator
// (FR-34, D-16); this Tenant only (FR-33). No PIN: reversible, not money.
export default defineEventHandler(async (event) => {
  const operator = await requireOperator(event)
  const raw = getRouterParam(event, 'groupId')
  const reservationGroupId = Number(raw)
  if (!raw || !Number.isInteger(reservationGroupId) || reservationGroupId <= 0) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid ReservationGroup id.' })
  }
  const body = await readValidatedBody(event, bodySchema.parse)
  const sql = getSharedDatabaseClient(useRuntimeConfig(event).databaseUrl)
  try {
    return await recordStatisticsExclusion(sql, {
      tenantId: operator.tenantId,
      reservationGroupId,
      excluded: body.excluded,
      note: body.note.trim(),
      operatorId: operator.id,
    })
  } catch (err) {
    if (err instanceof ReservationGroupNotFoundError) {
      throw createError({
        statusCode: 404,
        statusMessage: err.message,
        data: { code: 'ReservationGroupNotFoundError' },
      })
    }
    throw err
  }
})
