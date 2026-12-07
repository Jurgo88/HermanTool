import { useRuntimeConfig } from '#imports'
import { getSharedDatabaseClient } from '../../utils/db'
import { requireOperator } from '../../utils/operator-session'
import { formatClockMinute } from '../../contexts/availability-reservation'
import { getTenantSettings } from '../../utils/tenant-settings'

// S-27 Nastavenia (D-65; issue #215): the Tenant's policy values. The
// online-payment discount is null until the Tenant sets it (OQ #31).
export default defineEventHandler(async (event) => {
  const operator = await requireOperator(event)
  const sql = getSharedDatabaseClient(useRuntimeConfig(event).databaseUrl)
  const settings = await getTenantSettings(sql, operator.tenantId)
  // D-67 (#287): opening hours as "HH:MM" too, so the page computes no time.
  const openingHoursClock = settings.openingHours
    ? Object.fromEntries(
        [1, 2, 3, 4, 5, 6, 7].map((weekday) => {
          const hours = settings.openingHours?.[weekday as 1]
          return [
            weekday,
            hours
              ? { open: formatClockMinute(hours.open), close: formatClockMinute(hours.close) }
              : null,
          ]
        }),
      )
    : null
  // The times the admin can pick, every 30 minutes, also as text.
  const clockOptions = Array.from({ length: 49 }, (_, i) => formatClockMinute(i * 30))
  return { ...settings, openingHoursClock, clockOptions }
})
