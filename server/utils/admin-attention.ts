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
export function countDeliveryWork(
  legs: Pick<ScheduledLeg, 'day' | 'confirmed' | 'outsideZone' | 'fee' | 'feeAttested'>[],
  today: string,
): AdminAttention['delivery'] {
  let unpriced = 0
  let feeToAttest = 0
  for (const leg of legs) {
    if (!leg.confirmed || !leg.outsideZone) continue
    if (leg.fee === null) unpriced++
    else if (leg.day === today && leg.fee.amount > 0 && !leg.feeAttested) feeToAttest++
  }
  return { unpriced, feeToAttest }
}

export function isErasureStale(statuses: JobRunStatus[], now: Date): boolean {
  const lastSuccess = statuses.find((s) => s.jobName === 'evidence_erasure')?.latestSuccessfulRun
  if (!lastSuccess) return true
  return wholeMinutesBetween(lastSuccess.startedAt, now) > ERASURE_STALE_THRESHOLD_HOURS * 60
}

// Mirrors S-21's problem count: a failing job, or a backup that has never
// run (its workflow cannot start at all), plus a stale erasure.
export function systemNeedsAttention(statuses: JobRunStatus[], now: Date): boolean {
  const failing = statuses.some((s) => s.latestRun?.outcome === 'failure')
  const backupNeverRan = statuses.some((s) => s.jobName === 'database_backup' && !s.latestRun)
  return failing || backupNeverRan || isErasureStale(statuses, now)
}
