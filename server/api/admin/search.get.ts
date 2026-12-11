import { z } from 'zod'
import {
  EMPTY_SEARCH_RESULT,
  MAX_SEARCH_LENGTH,
  parseSearchQuery,
  searchAdmin,
  type AdminSearchResult,
} from '../../utils/admin-search'
import { createAvailabilityReservationDeps } from '../../utils/availability-reservation-deps'
import { requireOperator } from '../../utils/operator-session'

const querySchema = z.object({ q: z.string().max(MAX_SEARCH_LENGTH).default('') })

// #318 (S-23, C-30): the admin quick search. Read-only, Tenant-scoped
// (FR-33); too short a query answers empty rather than scanning everything.
export default defineEventHandler(async (event): Promise<AdminSearchResult> => {
  const operator = await requireOperator(event)
  const { q } = await getValidatedQuery(event, querySchema.parse)
  const query = parseSearchQuery(q)
  if (!query) return EMPTY_SEARCH_RESULT

  const { sql } = createAvailabilityReservationDeps(event)
  return searchAdmin(sql, { tenantId: operator.tenantId, query })
})
