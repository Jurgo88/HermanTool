import { addRentalDays, todayRentalDay } from '../../contexts/availability-reservation'
import { jobAlerts } from '../../utils/admin-attention'
import { buildAdminToday, type AdminToday } from '../../utils/admin-today'
import { createAvailabilityReservationDeps } from '../../utils/availability-reservation-deps'
import { createCatalogDeps } from '../../utils/catalog-deps'
import { createCustomerIdentityComplianceDeps } from '../../utils/customer-identity-compliance-deps'
import { listScheduledLegs } from '../../utils/delivery-schedule'
import { createHandoverPossessionDeps } from '../../utils/handover-possession-deps'
import { getJobRunStatuses } from '../../utils/job-run-ledger'
import { listTodaysPickups, listTodaysReturns } from '../../utils/operator-counter-views'
import { listNoShows, listOverdue } from '../../utils/overdue-noshow-views'
import { requireOperator } from '../../utils/operator-session'

// S-31 Dnes (D-79, #316): the Tenant's day for the admin's home. Read-only,
// Tenant-scoped (FR-33); today and tomorrow are the Tenant's RentalDays
// (D-51). Composes the same views the linked screens use, so S-31, S-08,
// S-29 and the bar's counts (#315) cannot disagree.
export default defineEventHandler(async (event): Promise<AdminToday> => {
  const operator = await requireOperator(event)
  const tenantId = operator.tenantId
  const today = todayRentalDay()
  const tomorrow = addRentalDays(today, 1)
  const now = new Date()

  const availability = createAvailabilityReservationDeps(event)
  const handover = createHandoverPossessionDeps(event)
  const catalog = createCatalogDeps(event)
  const customerIdentity = createCustomerIdentityComplianceDeps(event)
  const counterDeps = {
    availabilityRepo: availability.repo,
    handoverRepo: handover.repo,
    catalogRepo: catalog.repo,
    identityRepo: customerIdentity.repo,
  }

  try {
    const [pickups, returns, overdue, noShows, legs, statuses, tomorrowPickups] = await Promise.all(
      [
        listTodaysPickups(counterDeps, { tenantId, today }),
        listTodaysReturns(counterDeps, { tenantId, today }),
        listOverdue(
          { ...counterDeps, assetRegistryRepo: handover.assetRegistryRepo },
          { tenantId, today, now },
        ),
        listNoShows(counterDeps, { tenantId, today, now }),
        listScheduledLegs(availability.sql, { tenantId, fromDay: today, toDay: tomorrow }),
        getJobRunStatuses(availability.sql, tenantId),
        listTodaysPickups(counterDeps, { tenantId, today: tomorrow }),
      ],
    )

    return buildAdminToday({
      today,
      tomorrow,
      alerts: jobAlerts(statuses, now),
      overdue,
      pickups,
      returns,
      noShows,
      legs,
      tomorrowPickups,
    })
  } finally {
    await Promise.all([
      availability.close(),
      handover.close(),
      catalog.close(),
      customerIdentity.close(),
    ])
  }
})
