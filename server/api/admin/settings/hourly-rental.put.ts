import { z } from 'zod'
import { useRuntimeConfig } from '#imports'
import { parseClockMinute } from '../../../contexts/availability-reservation'
import { getSharedDatabaseClient } from '../../../utils/db'
import { requireOperator } from '../../../utils/operator-session'
import {
  InvalidHourlyRentalSettingsError,
  setHourlyRentalSettings,
} from '../../../utils/tenant-settings'

// The admin sends "HH:MM"; the server turns it into minutes (D-51).
const clock = z.string().regex(/^([01]\d|2[0-4]):(00|30)$/)
const day = z.object({ open: clock, close: clock }).nullable()
const bodySchema = z.object({
  // ISO weekday 1 (Monday) … 7 (Sunday); null = closed.
  openingHours: z.object({ 1: day, 2: day, 3: day, 4: day, 5: day, 6: day, 7: day }),
  bufferMinutes: z.number().int(),
  minMinutes: z.number().int(),
})

// S-27 (D-67, D-76; #287): opening hours, the buffer after an hourly
// Reservation and the shortest one. Attributed to the signed-in Operator
// (FR-34), Tenant from the session (FR-33). Not PIN-gated, like the other
// admin policy values.
export default defineEventHandler(async (event) => {
  const operator = await requireOperator(event)
  const body = await readValidatedBody(event, bodySchema.parse)
  const sql = getSharedDatabaseClient(useRuntimeConfig(event).databaseUrl)
  const openingHours = Object.fromEntries(
    Object.entries(body.openingHours).map(([weekday, hours]) => [
      weekday,
      hours ? { open: parseClockMinute(hours.open)!, close: parseClockMinute(hours.close)! } : null,
    ]),
  )
  try {
    return await setHourlyRentalSettings(sql, {
      tenantId: operator.tenantId,
      openingHours,
      bufferMinutes: body.bufferMinutes,
      minMinutes: body.minMinutes,
      operatorId: operator.id,
    })
  } catch (err) {
    if (err instanceof InvalidHourlyRentalSettingsError) {
      throw createError({ statusCode: 400, statusMessage: err.message, data: { code: err.name } })
    }
    throw err
  }
})
