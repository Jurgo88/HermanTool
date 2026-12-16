import { todayRentalDay } from '../../../contexts/availability-reservation'
import { getStatisticsOverview } from '../../../contexts/utilisation-reporting'
import { requireOperator } from '../../../utils/operator-session'
import { getSharedDatabaseClient } from '../../../utils/db'
import { createStatisticsDeps } from '../../../utils/statistics-deps'
import { countExcludedReservationGroups } from '../../../utils/statistics-exclusion'

// S-25 overview (D-63, FR-28, D-38, P6; issue #211): read-only, scoped to
// the signed-in Operator's Tenant (FR-33). "Today" is the Tenant's local
// day from Availability & Reservation, never the browser's (D-51).
export default defineEventHandler(async (event) => {
  const operator = await requireOperator(event)
  const { source } = createStatisticsDeps(event)
  const [overview, excludedGroupCount] = await Promise.all([
    getStatisticsOverview(source, { tenantId: operator.tenantId, today: todayRentalDay() }),
    // D-94: said on the page, so a figure is never quietly smaller.
    countExcludedReservationGroups(
      getSharedDatabaseClient(useRuntimeConfig(event).databaseUrl),
      operator.tenantId,
    ),
  ])
  return { ...overview, excludedGroupCount }
})
