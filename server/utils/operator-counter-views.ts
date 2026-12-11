// Operator counter views: today's pickups and returns (FR-42, W4/W5).
// "The practical daily worklist" — composes four contexts' published
// interfaces here, at the composition root, since none of Availability &
// Reservation, Handover & Possession, Customer Identity & Compliance or
// Catalog may import each other just to support a reporting view (D-02).
// Purely additive reads: no invariant is enforced or derived beyond what
// each context's own repository already guarantees.
import type { TenantId } from '../contexts/_shared'
import type { AvailabilityReservationRepository, Reservation } from '../contexts/availability-reservation'
import type { CatalogRepository } from '../contexts/catalog'
import type { CustomerIdentityComplianceRepository } from '../contexts/customer-identity-compliance'
import type { HandoverPossessionRepository, RentalAgreement } from '../contexts/handover-possession'

export interface OperatorCounterViewsDeps {
  availabilityRepo: AvailabilityReservationRepository
  handoverRepo: HandoverPossessionRepository
  identityRepo: CustomerIdentityComplianceRepository
  catalogRepo: CatalogRepository
}

export interface TodaysPickup {
  reservation: Reservation
  assetTypeName: string
  // D-55 (#304): the AssetType's operating caution, so the Operator can
  // remind the Customer at HandoverOut. Empty = none. Information only —
  // never a condition of HandoverOut (D-55 boundary).
  handlingNotice: string
  customerName: string
  // Issue #12/IR-12: the Counter UI's HandoverOut call needs this —
  // performHandoverOut takes customerId, not a ReservationGroup id.
  // Null in the same "don't disappear the row" spirit as the name
  // fallbacks below, though in practice D-14 guarantees exactly one
  // Customer per ReservationGroup once checkout has run.
  customerId: number | null
  // So the counter can call a Customer who has not turned up (W7).
  customerPhone: string | null
}

export interface TodaysReturn {
  reservation: Reservation
  rentalAgreement: RentalAgreement
  assetTypeName: string
  customerName: string
  customerId: number | null
  customerPhone: string | null
}

// Exported for server/utils/overdue-noshow-views.ts's own reuse — same
// lookup, same composition-root reasoning, no reason to duplicate it.
// Day Reservations first (no time), then hourly ones by their time; stable.
function byTime<T extends { period: { startMinute?: number; endMinute?: number } }>(
  reservations: T[],
  edge: 'start' | 'end',
): T[] {
  const key = (r: T) => (edge === 'start' ? r.period.startMinute : r.period.endMinute) ?? -1
  return [...reservations].sort((a, b) => key(a) - key(b))
}

export async function describeReservation(
  deps: Pick<OperatorCounterViewsDeps, 'catalogRepo' | 'identityRepo'>,
  tenantId: TenantId,
  reservation: Reservation,
): Promise<{
  assetTypeName: string
  handlingNotice: string
  customerName: string
  customerId: number | null
  customerPhone: string | null
}> {
  const [assetType, customer] = await Promise.all([
    deps.catalogRepo.getAssetType(tenantId, reservation.assetTypeId),
    deps.identityRepo.getCustomerByReservationGroup(tenantId, reservation.reservationGroupId),
  ])
  return {
    // Falls back to the raw id rather than throwing: a worklist should
    // still show up (with a placeholder label) if a name lookup ever
    // comes back empty, not disappear the whole row.
    assetTypeName: assetType?.name ?? `AssetType ${reservation.assetTypeId}`,
    handlingNotice: assetType?.handlingNotice ?? '',
    customerName: customer?.name ?? `ReservationGroup ${reservation.reservationGroupId}`,
    customerId: customer?.id ?? null,
    customerPhone: customer?.phone ?? null,
  }
}

// FR-42: Confirmed Reservations starting `today` that have not yet been
// handed out — the customers an Operator expects to walk in today.
export async function listTodaysPickups(
  deps: OperatorCounterViewsDeps,
  params: { tenantId: TenantId; today: string },
): Promise<TodaysPickup[]> {
  const pickups: TodaysPickup[] = []
  for (const reservation of await pendingPickups(deps, params)) {
    const described = await describeReservation(deps, params.tenantId, reservation)
    pickups.push({ reservation, ...described })
  }
  return pickups
}

// The pickups still to hand out today, undescribed — shared by the counter's
// list and the admin attention count (#315), so the two can never disagree.
async function pendingPickups(
  deps: Pick<OperatorCounterViewsDeps, 'availabilityRepo' | 'handoverRepo'>,
  params: { tenantId: TenantId; today: string },
): Promise<Reservation[]> {
  const { tenantId, today } = params
  // D-67 (#289): hourly pickups in time order, after the day ones.
  const reservations = byTime(await deps.availabilityRepo.listReservationsStartingOn(tenantId, today), 'start')

  const pending: Reservation[] = []
  for (const reservation of reservations) {
    const existingAgreement = await deps.handoverRepo.getRentalAgreementByReservation(tenantId, reservation.id)
    if (existingAgreement) continue // already handed out — not a pending pickup
    pending.push(reservation)
  }
  return pending
}

// FR-42: Confirmed Reservations ending `today` whose Asset has been
// handed out but not yet handed back — the customers an Operator
// expects to see return today.
export async function listTodaysReturns(
  deps: OperatorCounterViewsDeps,
  params: { tenantId: TenantId; today: string },
): Promise<TodaysReturn[]> {
  const returns: TodaysReturn[] = []
  for (const { reservation, rentalAgreement } of await expectedReturns(deps, params)) {
    const described = await describeReservation(deps, params.tenantId, reservation)
    returns.push({ reservation, rentalAgreement, ...described })
  }
  return returns
}

async function expectedReturns(
  deps: Pick<OperatorCounterViewsDeps, 'availabilityRepo' | 'handoverRepo'>,
  params: { tenantId: TenantId; today: string },
): Promise<{ reservation: Reservation; rentalAgreement: RentalAgreement }[]> {
  const { tenantId, today } = params
  const reservations = byTime(await deps.availabilityRepo.listReservationsEndingOn(tenantId, today), 'end')

  const expected: { reservation: Reservation; rentalAgreement: RentalAgreement }[] = []
  for (const reservation of reservations) {
    const rentalAgreement = await deps.handoverRepo.getRentalAgreementByReservation(tenantId, reservation.id)
    if (!rentalAgreement || rentalAgreement.handoverInAt) continue // never handed out, or already back
    expected.push({ reservation, rentalAgreement })
  }
  return expected
}

// #315 (S-23, FR-42): how much of today's counter worklist is still open —
// the same filters as the two lists above, without describing each entry.
export async function countTodaysCounterWork(
  deps: Pick<OperatorCounterViewsDeps, 'availabilityRepo' | 'handoverRepo'>,
  params: { tenantId: TenantId; today: string },
): Promise<{ pickups: number; returns: number }> {
  const [pickups, returns] = await Promise.all([pendingPickups(deps, params), expectedReturns(deps, params)])
  return { pickups: pickups.length, returns: returns.length }
}
