// The checks an intra-day line must pass before it is quoted or held
// (D-67, D-76; #287), composed at the utility layer: Availability &
// Reservation's rules with the Tenant's settings. Shared by the S-03 quote
// and the checkout so the two never disagree.
import {
  IntraDayPeriodNotBookableError,
  assertIntraDayBookable,
  isIntraDay,
  tenantMinuteOfDay,
  todayRentalDay,
  type IntraDayPolicy,
  type RentalPeriod,
} from '../contexts/availability-reservation'
import { intraDayPolicyOf, type TenantSettings } from './tenant-settings'

// Returns the policy when any line is intra-day (null when none is), after
// checking every intra-day line: the Tenant offers hourly rental, the time
// lies inside opening hours, lasts the minimum, has not begun, and the
// group asks for no Delivery and no online payment (D-76).
export function assertIntraDayLinesBookable(params: {
  periods: RentalPeriod[]
  settings: TenantSettings
  deliveryLegs: number
  paymentMethod?: 'online' | 'on_site'
  now?: Date
}): IntraDayPolicy | null {
  const intraDay = params.periods.filter(isIntraDay)
  if (intraDay.length === 0) return null
  const policy = intraDayPolicyOf(params.settings)
  if (!policy) throw new IntraDayPeriodNotBookableError('not_offered')
  if (params.deliveryLegs > 0) throw new IntraDayPeriodNotBookableError('delivery_not_offered')
  if (params.paymentMethod === 'online')
    throw new IntraDayPeriodNotBookableError('online_payment_not_offered')
  const now = params.now ?? new Date()
  const clock = { today: todayRentalDay(now), nowMinute: tenantMinuteOfDay(now) }
  for (const period of intraDay) assertIntraDayBookable(period, policy, clock)
  return policy
}
