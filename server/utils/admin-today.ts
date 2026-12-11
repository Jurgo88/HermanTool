// S-31 Dnes (D-79, #316): the Tenant's day for the admin's home, composed
// from the views the linked screens already use — the counter worklist
// (FR-42), Overdue and NoShow (FR-28, derived per request, never stored),
// the Delivery schedule (D-74, D-75) and the job-run ledger (D-41). This
// module only shapes what the endpoint gathered; it decides nothing new.
import type { RentalPeriod } from '../contexts/availability-reservation'
import { legFeeToAttest, legNeedsCall, legNeedsPrice, type JobAlerts } from './admin-attention'
import type { ScheduledLeg } from './delivery-schedule'
import type { TodaysPickup, TodaysReturn } from './operator-counter-views'
import type { NoShowEntry, OverdueEntry } from './overdue-noshow-views'

interface PersonView {
  assetTypeName: string
  customerName: string
  customerPhone: string | null
}

export interface DayEntryView extends PersonView {
  reservationId: number
  period: RentalPeriod
  // The group's Delivery (for a pickup) or Collection (for a return) the
  // same day, if any — the Operator is not waiting at the counter for it.
  viaDelivery: boolean
}

export interface OverdueView extends PersonView {
  reservationId: number
  assetId: number
  period: RentalPeriod
  daysOverdue: number
  lateMinutes: number | null
  shortfallDay: string | null
}

export interface NoShowView extends PersonView {
  reservationId: number
  period: RentalPeriod
}

export interface LegView {
  deliveryId: number
  leg: ScheduledLeg['leg']
  day: string
  requestedTime: string | null
  // D-80: the time agreed on the phone call, else the requested one.
  effectiveTime: string | null
  phoneConfirmed: boolean
  timeWindow: ScheduledLeg['timeWindow']
  address: string
  municipality: string | null
  customerName: string | null
  customerPhone: string | null
  // #315's rules, so S-31 and the bar's count agree.
  needsPrice: boolean
  feeToAttest: boolean
  needsCall: boolean
}

export interface AdminToday {
  today: string
  tomorrow: string
  alerts: JobAlerts
  overdue: OverdueView[]
  pickups: DayEntryView[]
  returns: DayEntryView[]
  noShows: NoShowView[]
  deliveries: LegView[]
  tomorrowPickups: DayEntryView[]
  tomorrowDeliveries: LegView[]
}

export interface AdminTodayInput {
  today: string
  tomorrow: string
  alerts: JobAlerts
  overdue: OverdueEntry[]
  pickups: TodaysPickup[]
  returns: TodaysReturn[]
  noShows: NoShowEntry[]
  // Legs on today and tomorrow, as listScheduledLegs returns them.
  legs: ScheduledLeg[]
  tomorrowPickups: TodaysPickup[]
}

const person = (entry: PersonView): PersonView => ({
  assetTypeName: entry.assetTypeName,
  customerName: entry.customerName,
  customerPhone: entry.customerPhone,
})

export function buildAdminToday(input: AdminTodayInput): AdminToday {
  const { today, tomorrow } = input
  // Pending groups wait on the Customer, not the Operator (D-79): not shown.
  const legs = input.legs.filter((leg) => leg.confirmed)

  const legKey = (groupId: number, leg: ScheduledLeg['leg'], day: string) =>
    `${groupId}:${leg}:${day}`
  const legKeys = new Set(legs.map((leg) => legKey(leg.reservationGroupId, leg.leg, leg.day)))

  const dayEntry =
    (leg: ScheduledLeg['leg'], day: string) =>
    (entry: TodaysPickup | TodaysReturn): DayEntryView => ({
      reservationId: entry.reservation.id,
      period: entry.reservation.period,
      ...person(entry),
      viaDelivery: legKeys.has(legKey(entry.reservation.reservationGroupId, leg, day)),
    })

  const todaysPickupIds = new Set(input.pickups.map((entry) => entry.reservation.id))

  const legView = (leg: ScheduledLeg): LegView => ({
    deliveryId: leg.deliveryId,
    leg: leg.leg,
    day: leg.day,
    requestedTime: leg.requestedTime,
    effectiveTime: leg.effectiveTime,
    phoneConfirmed: leg.phoneConfirmation !== null,
    timeWindow: leg.timeWindow,
    address: leg.address,
    municipality: leg.municipality,
    customerName: leg.customerName,
    customerPhone: leg.customerPhone,
    needsPrice: legNeedsPrice(leg),
    feeToAttest: legFeeToAttest(leg, today),
    needsCall: legNeedsCall(leg, { today, tomorrow }),
  })

  return {
    today,
    tomorrow,
    alerts: input.alerts,
    overdue: input.overdue.map((entry) => ({
      reservationId: entry.reservation.id,
      assetId: entry.rentalAgreement.assetId,
      period: entry.reservation.period,
      ...person(entry),
      daysOverdue: entry.daysOverdue,
      lateMinutes: entry.lateMinutes,
      shortfallDay: entry.shortfallDay,
    })),
    pickups: input.pickups.map(dayEntry('delivery', today)),
    returns: input.returns.map(dayEntry('collection', today)),
    // The NoShow view counts a pickup from its first day; today's are listed
    // once, under the pickups, where they can still be handed out.
    noShows: input.noShows
      .filter((entry) => !todaysPickupIds.has(entry.reservation.id))
      .map((entry) => ({
        reservationId: entry.reservation.id,
        period: entry.reservation.period,
        ...person(entry),
      })),
    deliveries: legs.filter((leg) => leg.day === today).map(legView),
    tomorrowPickups: input.tomorrowPickups.map(dayEntry('delivery', tomorrow)),
    tomorrowDeliveries: legs.filter((leg) => leg.day === tomorrow).map(legView),
  }
}
