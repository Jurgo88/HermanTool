import { addRentalDays, todayRentalDay } from '../../contexts/availability-reservation'
import {
  DELIVERY_ATTENTION_DAYS_AHEAD,
  countDeliveryWork,
  systemNeedsAttention,
  type AdminAttention,
} from '../../utils/admin-attention'
import { createAvailabilityReservationDeps } from '../../utils/availability-reservation-deps'
import { listScheduledLegs } from '../../utils/delivery-schedule'
import { createHandoverPossessionDeps } from '../../utils/handover-possession-deps'
import { getJobRunStatuses } from '../../utils/job-run-ledger'
import { countTodaysCounterWork } from '../../utils/operator-counter-views'
import { countOverdue } from '../../utils/overdue-noshow-views'
import { requireOperator } from '../../utils/operator-session'

// #315 (S-23): the counts on the admin OperatorBar — where work is waiting.
// Read-only, Tenant-scoped (FR-33), every day resolved against the Tenant's
// today (D-51). Overdue is derived here, never stored (FR-28).
export default defineEventHandler(async (event): Promise<AdminAttention> => {
  const operator = await requireOperator(event)
  const tenantId = operator.tenantId
  const today = todayRentalDay()
  const now = new Date()

  const availability = createAvailabilityReservationDeps(event)
  const handover = createHandoverPossessionDeps(event)
  const sql = availability.sql
  const views = { availabilityRepo: availability.repo, handoverRepo: handover.repo }

  try {
    const [counterWork, overdue, legs, statuses] = await Promise.all([
      countTodaysCounterWork(views, { tenantId, today }),
      countOverdue(views, { tenantId, today, now }),
      listScheduledLegs(sql, {
        tenantId,
        fromDay: today,
        toDay: addRentalDays(today, DELIVERY_ATTENTION_DAYS_AHEAD),
      }),
      getJobRunStatuses(sql, tenantId),
    ])

    return {
      today,
      counter: { ...counterWork, overdue },
      delivery: countDeliveryWork(legs, { today, tomorrow: addRentalDays(today, 1) }),
      systemNeedsAttention: systemNeedsAttention(statuses, now),
    }
  } finally {
    await Promise.all([availability.close(), handover.close()])
  }
})
