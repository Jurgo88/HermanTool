// Overdue & NoShow derivation (D-17, FR-28, FR-29, FR-30, W6, W7; issue
// #16). Both are DERIVED — neither is stored, neither emits a domain
// event (FR-28, P1: Reservation and Possession are separate clocks that
// never own each other). This file composes Availability & Reservation
// (the commercial clock) and Handover & Possession (the physical clock)
// at the composition root, since neither context may import the other
// just to support this query (D-02) — mirrors
// server/utils/operator-counter-views.ts exactly.
//
// Sending the actual reminder (the "notify the Customer on a schedule"
// half of FR-29) is issue #36 (Milestone 8, Notification — not built).
// This file only answers the query; nothing here sends anything.
import type { AssetRegistryRepository } from '../contexts/asset-registry'
import {
  isIntraDay,
  wholeMinutesBetween,
  type AvailabilityReservationRepository,
  type Reservation,
} from '../contexts/availability-reservation'
import type { CatalogRepository } from '../contexts/catalog'
import type { CustomerIdentityComplianceRepository } from '../contexts/customer-identity-compliance'
import {
  LATE_RETURN_TOLERANCE_MINUTES,
  intraDayEndInstant,
  type HandoverPossessionRepository,
  type RentalAgreement,
} from '../contexts/handover-possession'
import type { TenantId } from '../contexts/_shared'
import { describeReservation } from './operator-counter-views'

export interface OverdueNoShowViewsDeps {
  availabilityRepo: AvailabilityReservationRepository
  handoverRepo: HandoverPossessionRepository
  assetRegistryRepo: AssetRegistryRepository
  catalogRepo: CatalogRepository
  identityRepo: CustomerIdentityComplianceRepository
}

export interface OverdueEntry {
  reservation: Reservation
  rentalAgreement: RentalAgreement
  daysOverdue: number
  // D-67 (#289): for an hourly Reservation, the minutes since its reserved
  // end (it is Overdue once the 10-minute tolerance has passed); null for
  // a day Reservation.
  lateMinutes: number | null
  // Finding 12's fix for FR-29: the earliest day this Asset's continued
  // absence makes confirmed demand exceed Rentable supply for its
  // AssetType. Null means "unaffected" within the scan horizon —
  // ranked last, per Finding 12's proposed wording, not urgent right now.
  shortfallDay: string | null
  assetTypeName: string
  customerName: string
  customerPhone: string | null
}

export interface NoShowEntry {
  reservation: Reservation
  assetTypeName: string
  customerName: string
  customerPhone: string | null
}

// D-67: minutes since an hourly Reservation's reserved end, or null when it
// is not past the tolerance (or is a day Reservation). `any` keeps a past
// end even inside the tolerance, for showing an entry already listed.
function lateMinutesOf(reservation: Reservation, now: Date, any = false): number | null {
  const end = intraDayEndInstant(reservation.period)
  if (!end) return null
  const minutes = wholeMinutesBetween(end, now)
  if (any) return Math.max(0, minutes)
  return minutes > LATE_RETURN_TOLERANCE_MINUTES ? minutes : null
}

function hasNotStartedYet(reservation: Reservation, now: Date): boolean {
  const { period } = reservation
  if (!isIntraDay(period)) return false
  const end = intraDayEndInstant(period)!
  const start = end.getTime() - (period.endMinute - period.startMinute) * 60_000
  return now.getTime() < start
}

function addOneDay(day: string): string {
  const date = new Date(`${day}T00:00:00.000Z`)
  date.setUTCDate(date.getUTCDate() + 1)
  return date.toISOString().slice(0, 10)
}

function daysBetween(from: string, to: string): number {
  const fromMs = new Date(`${from}T00:00:00.000Z`).getTime()
  const toMs = new Date(`${to}T00:00:00.000Z`).getTime()
  return Math.round((toMs - fromMs) / 86_400_000)
}

// How far forward to look for a shortfall day before calling an Asset
// "unaffected" (Finding 12). Pilot-scale pragmatic horizon, not a domain
// invariant — same spirit as PENDING_EXPIRY_MINUTES's own placeholder
// framing in server/contexts/availability-reservation/reservation.ts.
const SHORTFALL_SCAN_HORIZON_DAYS = 90

async function findShortfallDay(
  deps: Pick<OverdueNoShowViewsDeps, 'availabilityRepo' | 'assetRegistryRepo'>,
  params: { tenantId: TenantId; assetTypeId: number; from: string },
): Promise<string | null> {
  const rentable = await deps.assetRegistryRepo.getRentableCount(params.tenantId, params.assetTypeId)
  let day = params.from
  for (let i = 0; i < SHORTFALL_SCAN_HORIZON_DAYS; i++) {
    // Strictly EXCEEDS, not merely meets, capacity (FR-29/Finding 12: "demand
    // exceed supply"). Reservations already confirmed at <= rentable count
    // were valid commitments under D-08 at the time they were made; equal to
    // capacity is full utilisation, not a shortfall this Asset's absence causes.
    const active = await deps.availabilityRepo.countActiveReservations(params.tenantId, params.assetTypeId, day)
    if (active > rentable) return day
    day = addOneDay(day)
  }
  return null
}

// The Possessions that are Overdue right now, unranked and undescribed —
// shared by the Overdue list and the admin attention count (#315).
async function overduePossessions(
  deps: Pick<OverdueNoShowViewsDeps, 'availabilityRepo' | 'handoverRepo'>,
  params: { tenantId: TenantId; today: string; now: Date },
): Promise<{ reservation: Reservation; rentalAgreement: RentalAgreement }[]> {
  const { tenantId, today, now } = params
  // D-67 (#289): an hourly Reservation ending today is Overdue too, once its
  // end plus the tolerance has passed — derived from the clock, never stored.
  const endingToday = (await deps.availabilityRepo.listReservationsEndingOn(tenantId, today)).filter(
    (reservation) => lateMinutesOf(reservation, now) !== null,
  )
  const candidates = [
    ...(await deps.availabilityRepo.listReservationsEndedBefore(tenantId, today)),
    ...endingToday,
  ]

  const overdue: { reservation: Reservation; rentalAgreement: RentalAgreement }[] = []
  for (const reservation of candidates) {
    const rentalAgreement = await deps.handoverRepo.getRentalAgreementByReservation(tenantId, reservation.id)
    // never handed out, already back, or already declared LostAsset (#26) —
    // nothing left to get back through this view (D-17, FR-31).
    if (!rentalAgreement || rentalAgreement.handoverInAt || rentalAgreement.declaredLostAt) continue
    overdue.push({ reservation, rentalAgreement })
  }
  return overdue
}

// #315 (S-23, FR-28): how many Possessions are Overdue — derived, never stored.
export async function countOverdue(
  deps: Pick<OverdueNoShowViewsDeps, 'availabilityRepo' | 'handoverRepo'>,
  params: { tenantId: TenantId; today: string; now?: Date },
): Promise<number> {
  const { now = new Date(), ...rest } = params
  return (await overduePossessions(deps, { ...rest, now })).length
}

// FR-28/FR-29/D-17: an Overdue is a RentalAgreement whose Possession has
// outlived its Reservation's RentalPeriod — handoverInAt still null,
// past the period's own end day. Ranked by shortfallDay ascending, with
// null (unaffected) last (Finding 12) — never by days late, which FR-29
// explicitly rejects as the ranking key.
export async function listOverdue(
  deps: OverdueNoShowViewsDeps,
  params: { tenantId: TenantId; today: string; now?: Date },
): Promise<OverdueEntry[]> {
  const { tenantId, today, now = new Date() } = params
  const entries: OverdueEntry[] = []
  const shortfallByAssetType = new Map<number, string | null>()

  for (const { reservation, rentalAgreement } of await overduePossessions(deps, {
    tenantId,
    today,
    now,
  })) {
    if (!shortfallByAssetType.has(reservation.assetTypeId)) {
      const shortfallDay = await findShortfallDay(deps, { tenantId, assetTypeId: reservation.assetTypeId, from: today })
      shortfallByAssetType.set(reservation.assetTypeId, shortfallDay)
    }

    const { assetTypeName, customerName, customerPhone } = await describeReservation(deps, tenantId, reservation)
    entries.push({
      reservation,
      rentalAgreement,
      daysOverdue: daysBetween(reservation.period.endDay, today),
      lateMinutes: isIntraDay(reservation.period) ? lateMinutesOf(reservation, now, true) : null,
      shortfallDay: shortfallByAssetType.get(reservation.assetTypeId)!,
      assetTypeName,
      customerName,
      customerPhone,
    })
  }

  return entries.sort((a, b) => {
    if (a.shortfallDay === b.shortfallDay) return a.reservation.id - b.reservation.id
    if (a.shortfallDay === null) return 1
    if (b.shortfallDay === null) return -1
    return a.shortfallDay < b.shortfallDay ? -1 : 1
  })
}

// FR-28/FR-30/D-17, W7: a Reservation whose RentalPeriod began without a
// HandoverOut. Stays one for as long as no HandoverOut exists, however
// many days have passed — no automatic timeout (D-17). Does NOT release
// the RentalDays; that would be W11's cancellation policy (OQ #1,
// launch-blocking, untouched here).
export async function listNoShows(
  deps: Pick<OverdueNoShowViewsDeps, 'availabilityRepo' | 'handoverRepo' | 'catalogRepo' | 'identityRepo'>,
  params: { tenantId: TenantId; today: string; now?: Date },
): Promise<NoShowEntry[]> {
  const { tenantId, today, now = new Date() } = params
  // D-67 (#289): an hourly Reservation is not a NoShow before its start time.
  // D-92: a NoShow the Operator resolved leaves the lists (the counter's and
  // the admin's alike — one view, no second logic).
  const [started, resolved] = await Promise.all([
    deps.availabilityRepo.listReservationsStartedOnOrBefore(tenantId, today),
    deps.availabilityRepo.listResolvedNoShowReservationIds(tenantId),
  ])
  const candidates = started.filter(
    (reservation) => !hasNotStartedYet(reservation, now) && !resolved.has(reservation.id),
  )

  const entries: NoShowEntry[] = []
  for (const reservation of candidates) {
    const rentalAgreement = await deps.handoverRepo.getRentalAgreementByReservation(tenantId, reservation.id)
    if (rentalAgreement) continue // already handed out — not a NoShow
    const { assetTypeName, customerName, customerPhone } = await describeReservation(deps, tenantId, reservation)
    entries.push({ reservation, assetTypeName, customerName, customerPhone })
  }
  return entries
}
