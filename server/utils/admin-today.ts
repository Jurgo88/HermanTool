// S-31 Dnes (D-79, #316): the Tenant's day for the admin's home, composed
// from the views the linked screens already use — the counter worklist
// (FR-42), Overdue and NoShow (FR-28, derived per request, never stored),
// the Delivery schedule (D-74, D-75) and the job-run ledger (D-41). This
// module only shapes what the endpoint gathered; it decides nothing new.
import type { RentalPeriod } from '../contexts/availability-reservation'
import { legFeeToAttest, legNeedsCall, legNeedsPrice, type JobAlerts } from './admin-attention'
import type { AssetTypeUnitSummary } from './asset-type-units'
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
  // D-92: paid on site and nothing paid yet — "Zrušiť – neprišiel" is offered.
  canCancel: boolean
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

// S-32 (D-89, #355): one row of "Dnešný plán" — every pickup, return and
// Delivery/Collection leg of today, in time order. `time` is "HH:MM" for an
// hourly Reservation or a leg with a time; null for a day rental, which can
// happen any time the shop is open.
export interface PlanRow {
  key: string
  kind: 'pickup' | 'return' | 'delivery' | 'collection'
  time: string | null
  // The AssetType for a pickup or return; the address for a leg.
  subject: string
  customerName: string | null
  note: 'viaDelivery' | 'viaCollection' | 'needsCall' | 'needsPrice' | 'feeToAttest' | null
}

// S-32 (D-89, D-88, D-87): what the Náradie section needs from the Operator.
export interface CatalogAttention {
  // Published tools nobody can rent (D-87), with up to three names.
  poolEmptyCount: number
  poolEmptySample: string[]
  // Units registered and never in service yet — waiting for their label (W9).
  toLabelCount: number
}

export type PartOfDay = 'morning' | 'day' | 'evening'

export interface AdminToday {
  today: string
  tomorrow: string
  partOfDay: PartOfDay
  catalog: CatalogAttention
  plan: PlanRow[]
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
  // The Tenant's wall-clock hour now (D-51: the server says what time it is).
  hour: number
  assetTypes: { id: number; name: string; published: boolean }[]
  unitSummaries: AssetTypeUnitSummary[]
  // D-92: NoShows that may be cancelled (on site, nothing paid).
  cancellableNoShowIds?: ReadonlySet<number>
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

const clock = (minute: number) =>
  `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`

export function partOfDayAt(hour: number): PartOfDay {
  if (hour < 10) return 'morning'
  if (hour < 18) return 'day'
  return 'evening'
}

export function catalogAttention(
  assetTypes: AdminTodayInput['assetTypes'],
  unitSummaries: AssetTypeUnitSummary[],
): CatalogAttention {
  const units = new Map(unitSummaries.map((summary) => [summary.assetTypeId, summary]))
  const poolEmpty = assetTypes.filter(
    (assetType) => assetType.published && (units.get(assetType.id)?.poolEmpty ?? true),
  )
  return {
    poolEmptyCount: poolEmpty.length,
    poolEmptySample: poolEmpty.slice(0, 3).map((assetType) => assetType.name),
    toLabelCount: unitSummaries.reduce((sum, summary) => sum + summary.toLabel, 0),
  }
}

// Untimed rows (day rentals) first — they are due whenever the shop is
// open — then the timed ones by time; ties keep pickups before returns.
function sortPlan(rows: PlanRow[]): PlanRow[] {
  const rank = { pickup: 0, delivery: 1, return: 2, collection: 3 }
  return [...rows].sort(
    (a, b) =>
      Number(a.time !== null) - Number(b.time !== null) ||
      (a.time ?? '').localeCompare(b.time ?? '') ||
      rank[a.kind] - rank[b.kind],
  )
}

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

  const pickups = input.pickups.map(dayEntry('delivery', today))
  const returns = input.returns.map(dayEntry('collection', today))
  const todaysLegs = legs.filter((leg) => leg.day === today).map(legView)

  const plan = sortPlan([
    ...pickups.map((entry): PlanRow => ({
      key: `pickup-${entry.reservationId}`,
      kind: 'pickup',
      time: entry.period.startMinute === undefined ? null : clock(entry.period.startMinute),
      subject: entry.assetTypeName,
      customerName: entry.customerName,
      note: entry.viaDelivery ? 'viaDelivery' : null,
    })),
    ...returns.map((entry): PlanRow => ({
      key: `return-${entry.reservationId}`,
      kind: 'return',
      time: entry.period.endMinute === undefined ? null : clock(entry.period.endMinute),
      subject: entry.assetTypeName,
      customerName: entry.customerName,
      note: entry.viaDelivery ? 'viaCollection' : null,
    })),
    ...todaysLegs.map((leg): PlanRow => ({
      key: `leg-${leg.deliveryId}`,
      kind: leg.leg,
      time: leg.effectiveTime,
      subject: leg.municipality ? `${leg.address}, ${leg.municipality}` : leg.address,
      customerName: leg.customerName,
      note: leg.needsCall
        ? 'needsCall'
        : leg.needsPrice
          ? 'needsPrice'
          : leg.feeToAttest
            ? 'feeToAttest'
            : null,
    })),
  ])

  return {
    today,
    tomorrow,
    partOfDay: partOfDayAt(input.hour),
    catalog: catalogAttention(input.assetTypes, input.unitSummaries),
    plan,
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
    pickups,
    returns,
    // The NoShow view counts a pickup from its first day; today's are listed
    // once, under the pickups, where they can still be handed out.
    noShows: input.noShows
      .filter((entry) => !todaysPickupIds.has(entry.reservation.id))
      .map((entry) => ({
        reservationId: entry.reservation.id,
        period: entry.reservation.period,
        ...person(entry),
        canCancel: input.cancellableNoShowIds?.has(entry.reservation.id) ?? false,
      })),
    deliveries: todaysLegs,
    tomorrowPickups: input.tomorrowPickups.map(dayEntry('delivery', tomorrow)),
    tomorrowDeliveries: legs.filter((leg) => leg.day === tomorrow).map(legView),
  }
}
