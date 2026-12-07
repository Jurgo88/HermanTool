import { createError } from 'h3'
import { todayRentalDay } from '../../contexts/availability-reservation'
import { requireOperator } from '../../utils/operator-session'
import { getSharedDatabaseClient } from '../../utils/db'
import {
  groupReservationRows,
  InvalidReservationListQueryError,
  listReservationRows,
  parseReservationListQuery,
} from '../../utils/reservation-list-view'

// S-30 Rezervácie: read-only, scoped to the signed-in Operator's
// Tenant (FR-33). "Today" is the Tenant's day, never the browser's (D-51).
// No PIN: a report, not an attestation (FR-36).
export default defineEventHandler(async (event) => {
  const operator = await requireOperator(event)
  const today = todayRentalDay()

  let query
  try {
    query = parseReservationListQuery(getQuery(event), today)
  } catch (error) {
    if (error instanceof InvalidReservationListQueryError) {
      throw createError({
        statusCode: 400,
        statusMessage: 'Invalid reservation list query.',
        data: { code: 'InvalidReservationListQueryError' },
      })
    }
    throw error
  }

  const sql = getSharedDatabaseClient(useRuntimeConfig(event).databaseUrl)
  const { rows, truncated } = await listReservationRows(sql, { tenantId: operator.tenantId, query })
  return {
    today,
    fromDay: query.fromDay,
    toDay: query.toDay,
    states: query.states,
    truncated,
    groups: groupReservationRows(rows, today),
  }
})
