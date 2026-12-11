// #315 (S-23): what the admin shell counts. A count appears only where the
// Operator has to act, on the surface where they act, and is gone once the
// work is done — never an informational total. Every figure is derived on
// the server (FR-28: derived facts, never stored; D-51: the Tenant's day).
import { wholeMinutesBetween } from '../contexts/availability-reservation'
import type { JobRunStatus } from './job-run-ledger'
import type { ScheduledLeg } from './delivery-schedule'

export interface AdminAttention {
  // The Tenant's today the counts were built for (D-51).
  today: string
  counter: {
    // FR-42: today's pickups not yet handed out + returns not yet received.
    pickups: number
    returns: number
    // FR-28/D-17: Overdue Possessions, derived.
    overdue: number
  }
  delivery: {
    // Outside-zone legs ahead with no price yet (no km entered).
    unpriced: number
    // Outside-zone legs today whose driver's fee is not attested yet.
    feeToAttest: number
    // D-80 (#321): legs today or tomorrow whose time nobody has confirmed
    // with the Customer by phone yet (D-75).
    toCall: number
  }
  // S-21: some job's last run failed, the backup has never run, or the
  // identity-evidence erasure is stale.
  systemNeedsAttention: boolean
}

// How far ahead the Dovoz count looks — the same window S-29 lists, so the
// count never points at a leg the Operator cannot see there.
export const DELIVERY_ATTENTION_DAYS_AHEAD = 14

// The erasure job runs daily at 03:00 UTC
// (.github/workflows/erase-expired-identity-evidence.yml) — "stale" means
// later than one scheduled run plus a couple of hours' grace for a delayed
// CI run. Moved here from S-21 so the browser does no date arithmetic.
export const ERASURE_STALE_THRESHOLD_HOURS = 26

// Unconfirmed groups wait on the Customer, not the Operator: not counted.
// A fee of 0 is included in the service and needs no attestation (S-29).
type LegFacts = Pick<
  ScheduledLeg,
  'day' | 'confirmed' | 'outsideZone' | 'fee' | 'feeAttested' | 'phoneConfirmation'
>

export function legNeedsPrice(leg: LegFacts): boolean {
  return leg.confirmed && leg.outsideZone && leg.fee === null
}

export function legFeeToAttest(leg: LegFacts, today: string): boolean {
  return (
    leg.confirmed &&
    leg.outsideZone &&
    leg.fee !== null &&
    leg.day === today &&
    leg.fee.amount > 0 &&
    !leg.feeAttested
  )
}

// D-80 (owner, 11 Dec 2026): the call is due for today's and tomorrow's
// legs — the day before is when the Operator rings round.
export function legNeedsCall(leg: LegFacts, days: { today: string; tomorrow: string }): boolean {
  return (
    leg.confirmed &&
    leg.phoneConfirmation === null &&
    (leg.day === days.today || leg.day === days.tomorrow)
  )
}

export function countDeliveryWork(
  legs: LegFacts[],
  days: { today: string; tomorrow: string },
): AdminAttention['delivery'] {
  return {
    unpriced: legs.filter(legNeedsPrice).length,
    feeToAttest: legs.filter((leg) => legFeeToAttest(leg, days.today)).length,
    toCall: legs.filter((leg) => legNeedsCall(leg, days)).length,
  }
}

export function isErasureStale(statuses: JobRunStatus[], now: Date): boolean {
  const lastSuccess = statuses.find((s) => s.jobName === 'evidence_erasure')?.latestSuccessfulRun
  if (!lastSuccess) return true
  return wholeMinutesBetween(lastSuccess.startedAt, now) > ERASURE_STALE_THRESHOLD_HOURS * 60
}

export interface JobAlerts {
  // Jobs whose last run failed (S-21 explains each).
  failingJobs: JobRunStatus['jobName'][]
  // The backup records itself only once it has run: never run = cannot start.
  backupNeverRan: boolean
  erasureStale: boolean
}

export function jobAlerts(statuses: JobRunStatus[], now: Date): JobAlerts {
  return {
    failingJobs: statuses.filter((s) => s.latestRun?.outcome === 'failure').map((s) => s.jobName),
    backupNeverRan: statuses.some((s) => s.jobName === 'database_backup' && !s.latestRun),
    erasureStale: isErasureStale(statuses, now),
  }
}

// Mirrors S-21's problem count: a failing job, or a backup that has never
// run (its workflow cannot start at all), plus a stale erasure.
export function systemNeedsAttention(statuses: JobRunStatus[], now: Date): boolean {
  const alerts = jobAlerts(statuses, now)
  return alerts.failingJobs.length > 0 || alerts.backupNeverRan || alerts.erasureStale
}
