// Domain types for Availability & Reservation [MVP · CORE] (Part 1 §4,
// §5, §6; D-04, D-08, D-13, D-18). See ./index.ts for the context's
// boundary and citations.
import type { MonetaryAmount, TenantId } from '../_shared'
import type { HoldsRelease, RentalPeriod } from './rental-period'

export type { RentalPeriod } from './rental-period'

// D-18: the complete list. No Fulfilled, and there must never be one — a
// Reservation is never closed, completed or fulfilled by anything
// physical (Part 1: Possession and Reservation are separate clocks that
// never own each other).
export type ReservationState = 'pending' | 'confirmed' | 'cancelled' | 'expired'

// D-13: the set of Reservations created in one checkout and the single
// Payment covering them, and nothing else. No status, no RentalPeriod,
// no availability invariant of its own — each Reservation carries those.
//
// termsVersion/termsAcceptedAt (D-35, F1 KNOWN GAP): mechanics only.
// termsVersion is an opaque, versioned identifier referencing wherever
// the terms document actually lives — never the terms text itself, and
// never invented here (no legal counsel has reviewed the actual content
// or the pre-contractual information catalogue yet). Both null until
// recordTermsAcceptance is called; both set together, never one without
// the other (see the migration's paired-presence check).
// D-65: how the group's rental fee is paid — online (Stripe, D-26) or on
// site through the Tenant's eKasa, attested by an Operator. A property of
// the group because the group carries the one rental fee (D-13).
export type PaymentMethod = 'online' | 'on_site'

export interface ReservationGroup {
  id: number
  tenantId: TenantId
  paymentMethod: PaymentMethod
  createdAt: Date
  termsVersion: string | null
  termsAcceptedAt: Date | null
}

// D-04: binds to an AssetType, never to an Asset — instance choice is
// deferred to HandoverOut (Handover & Possession, not this context).
export interface Reservation {
  id: number
  tenantId: TenantId
  reservationGroupId: number
  assetTypeId: number
  period: RentalPeriod
  state: ReservationState
  pendingExpiresAt: Date
  createdAt: Date
  stateChangedAt: Date
  // D-63, D-21 (#238): the day rate in force at checkout, recorded as a
  // fact for reporting. This context never computes or reads a price —
  // the composition root hands it over from Catalog. Null for rows
  // created before it was recorded.
  dayRate: MonetaryAmount | null
  // D-76: where an intra-day Reservation's hold ends (its end plus the
  // buffer in force at checkout); null for a day Reservation.
  holdEndMinute: number | null
  // D-84: from where the Reservation no longer holds capacity, once its
  // Asset is back in the pool early; null while it holds its whole period.
  holdsReleasedFrom: HoldsRelease | null
}

export class AvailabilityReservationError extends Error {
  constructor(message: string) {
    super(message)
    this.name = new.target.name
  }
}

export class ReservationGroupNotFoundError extends AvailabilityReservationError {
  constructor(reservationGroupId: number) {
    super(`ReservationGroup ${reservationGroupId} does not exist for this Tenant.`)
  }
}

export class ReservationNotFoundError extends AvailabilityReservationError {
  constructor(reservationId: number) {
    super(`Reservation ${reservationId} does not exist for this Tenant.`)
  }
}

export class EmptyReservationGroupError extends AvailabilityReservationError {
  constructor() {
    super('A ReservationGroup must contain at least one Reservation line (D-13).')
  }
}

export class InvalidTermsVersionError extends AvailabilityReservationError {
  constructor() {
    super('termsVersion must be a non-empty identifier (D-35).')
  }
}

// FR-09: payment may start only after terms acceptance is recorded.
// Thrown by assertTermsAccepted — a guard for a future Payments-side
// caller (Milestone 5, not built here) to use before starting a charge.
export class TermsNotAcceptedError extends AvailabilityReservationError {
  constructor(reservationGroupId: number) {
    super(`ReservationGroup ${reservationGroupId} has no recorded terms acceptance (D-35, FR-09).`)
  }
}

// D-08: strict no-overbooking, no buffer. Thrown when an AssetType has no
// Rentable capacity left for a given RentalDay, after the D-33
// reap-on-contention step has already tried to free a stale Pending hold.
export class AssetTypeUnavailableError extends AvailabilityReservationError {
  constructor(
    public readonly assetTypeId: number,
    public readonly day: string,
  ) {
    super(`AssetType ${assetTypeId} has no Rentable capacity left on ${day}.`)
  }
}

// D-57: an Accessory is reserved only alongside a principal — in the same
// ReservationGroup, for the same RentalPeriod, and never more units of
// the Accessory than of its principals for that period.
export class AccessoryWithoutPrincipalError extends AvailabilityReservationError {
  constructor(public readonly accessoryAssetTypeId: number) {
    super(
      `Accessory AssetType ${accessoryAssetTypeId} needs at least as many Reservations of one of its ` +
        'principals in the same ReservationGroup and RentalPeriod.',
    )
  }
}

// A Reservation was not in the state a transition requires — e.g.
// confirming or cancelling one that is already Cancelled or Expired.
// D-92: how the Operator resolved a NoShow. 'later' — the Customer will
// still come, the Reservation stands; 'cancelled' — cancelled and released.
export type NoShowOutcome = 'later' | 'cancelled'

export interface NoShowResolution {
  reservationId: number
  outcome: NoShowOutcome
  note: string
  operatorId: string
  resolvedAt: string
}

// D-92: cancelling a NoShow is allowed only where nothing was paid — an
// on-site group with no rental fee attested. Everything else waits on OQ #1.
export class NoShowCancelNotAllowedError extends AvailabilityReservationError {
  constructor(reservationId: number) {
    super(`Reservation ${reservationId} was paid or paid online; it cannot be cancelled here (D-92, OQ #1).`)
  }
}

// D-92: a NoShow is resolved once.
export class NoShowAlreadyResolvedError extends AvailabilityReservationError {
  constructor(reservationId: number) {
    super(`The NoShow of Reservation ${reservationId} is already resolved.`)
  }
}

export class ReservationNotActiveError extends AvailabilityReservationError {
  constructor(reservationId: number, state: ReservationState) {
    super(`Reservation ${reservationId} is ${state} and cannot be confirmed or cancelled.`)
  }
}

// D-37 / Finding 3: PaymentReceived arrived for a ReservationGroup where
// at least one Reservation's RentalDays could not be re-acquired after
// expiry. Availability & Reservation never processes refunds (D-07) — it
// reports failure so a Payments-side caller can trigger one automatically.
export class ReservationGroupReacquireFailedError extends AvailabilityReservationError {
  constructor(
    public readonly reservationGroupId: number,
    public readonly failedReservationIds: number[],
  ) {
    super(
      `ReservationGroup ${reservationGroupId} could not be confirmed: RentalDays for Reservation(s) ` +
        `${failedReservationIds.join(', ')} could not be re-acquired after expiry (D-37).`,
    )
  }
}
