// Availability & Reservation [MVP · CORE] — owns Reservation,
// ReservationGroup, and the day-granularity availability calendar. Holds
// the D-08 no-overbooking invariant under concurrency via D-33's
// materialised per-(AssetType, day) holds mechanism (Part 4 §16 D-33,
// Finding 4, R-08). Part 1 §4; D-04, D-08, D-09, D-13, D-18, D-33, D-37.
//
// Dependency direction (Part 1 §4 context map): downstream of Catalog,
// Asset Registry and Payments; upstream of Handover & Possession and
// Notification. Imports Asset Registry's published interface only (its
// `getRentablePoolCount` — D-38, the rentable+in_possession+
// under_inspection pool, not the literal Rentable-status count —
// composed inside the same transaction as the D-33 hold increment, see
// ./repository.ts) and must never reach into its internals. Must never
// import Handover & Possession, Notification or Payments at all — none
// of those contexts exist yet.
//
// Two distinct "availability" computations live here, and they are not
// the same mechanism:
//   - The READ side (FR-03, ./reservation.ts's getAvailableCount): a
//     live, non-transactional query for display — Rentable Assets minus
//     active Reservations, lazily excluding an unswept-but-expired
//     Pending (D-25).
//   - The WRITE side (D-33, ./repository.ts's tryIncrementHold): the
//     materialised holds counter that atomically gates NEW hold
//     attempts under concurrency. It exists because a plain COUNT(*) has
//     no row for Postgres to lock — see the module docs on
//     ./repository.ts and ./reservation.ts for the full reasoning.
//
// sweepExpiredReservations (D-25 §14.2, Finding 3, FR-08) is the
// proactive counterpart to reap-on-contention: it never affects D-08's
// correctness (that never depended on sweep timeliness), but without it
// an abandoned Pending on an AssetType nobody else contests would sit
// unswept indefinitely. Wired to server/api/internal/reservations/
// sweep-expired.post.ts, called on a schedule by GitHub Actions.
//
// recordTermsAcceptance / assertTermsAccepted (D-35, F1 KNOWN GAP, Part
// 5 Finding 1) are mechanics only, same posture as cancellation: no
// legal counsel has reviewed the actual terms content or the
// pre-contractual information catalogue, and the withdrawal-right
// section can't be written until OQ #1 (cancellation policy) resolves.
// termsVersion is an opaque reference to wherever that content actually
// lives — never modelled here.
//
// Scope note: checkout/confirm/cancel/terms-acceptance have no
// server/api route yet — that is a separate, later piece of work.
// Cancellation is mechanics only (release-on-cancel); the cancellation
// WORKFLOW (W11) stays unbuilt pending OQ #1 (CLAUDE.md KNOWN GAPS).
export type { HoldsRelease, RentalPeriod } from './rental-period'
export {
  SLOT_MINUTES,
  TENANT_TIME_ZONE,
  addRentalDays,
  formatClockMinute,
  heldSlotsByDay,
  holdEndMinuteOf,
  holdsReleaseAt,
  remainingHeldSlotsByDay,
  intraDayLengthInMinutes,
  isIntraDay,
  parseClockMinute,
  startedDaysOfMinutes,
  wholeMinutesBetween,
  tenantMinuteOfDay,
  weekdayOf,
  eachDayOfMonth,
  intersectRentalPeriods,
  periodOfMonth,
  periodOfYear,
  shiftMonth,
  shiftRentalPeriod,
  InvalidLocalDateTimeError,
  InvalidMonthError,
  InvalidRentalPeriodError,
  eachDayOfPeriod,
  monthOfDay,
  parseTenantLocalDateTime,
  rentalPeriodLengthInDays,
  todayRentalDay,
  validateRentalPeriod,
} from './rental-period'

export type { BookableStart, IntraDayHold, IntraDayPolicy, OpeningHours } from './intra-day'
export {
  IntraDayPeriodNotBookableError,
  InvalidOpeningHoursError,
  assertIntraDayBookable,
  assertValidOpeningHours,
  availableForDayRental,
  bookableIntraDayTimes,
  openingHoursOn,
  slotUsage,
} from './intra-day'

export type { AvailabilityDay, AvailabilityLevel, AvailabilityMonth } from './availability-calendar'
export { availabilityLevel, getAvailabilityMonth } from './availability-calendar'

export type { JointDemand } from './joint-availability'
export {
  NEAREST_JOINT_PERIODS_HORIZON_DAYS,
  NEAREST_JOINT_PERIODS_LIMIT,
  findNearestJointPeriods,
} from './joint-availability'

export type {
  NoShowOutcome,
  NoShowResolution,
  PaymentMethod,
  Reservation,
  ReservationGroup,
  ReservationState,
} from './types'

// Error classes are exported as values (not `export type`) so callers
// can use `instanceof` — they are thrown, not just typed, by
// ./reservation.ts.
export {
  AccessoryWithoutPrincipalError,
  AvailabilityReservationError,
  AssetTypeUnavailableError,
  EmptyReservationGroupError,
  InvalidTermsVersionError,
  NoShowAlreadyResolvedError,
  NoShowCancelNotAllowedError,
  ReservationGroupNotFoundError,
  ReservationGroupReacquireFailedError,
  ReservationNotActiveError,
  ReservationNotFoundError,
  TermsNotAcceptedError,
} from './types'

export type { AvailabilityReservationRepository, CapacitySource, NewReservation } from './repository'
export { createPostgresAvailabilityReservationRepository } from './repository'

export type { AcquisitionHooks, IntraDayCheckoutPolicy, ReservationLine } from './reservation'
export {
  PENDING_EXPIRY_MINUTES,
  assertAccessoriesAccompanied,
  assertTermsAccepted,
  cancelReservation,
  checkoutReservationGroup,
  confirmReservationGroup,
  getAvailableCount,
  getAvailableCountsForPeriod,
  getBookableIntraDayTimes,
  recordTermsAcceptance,
  releaseRemainingHolds,
  resolveNoShow,
  sweepExpiredReservations,
} from './reservation'
