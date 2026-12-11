import { describe, expect, it } from 'vitest'
import type { TenantId } from '../../../server/contexts/_shared'
import {
  countDeliveryWork,
  isErasureStale,
  systemNeedsAttention,
} from '../../../server/utils/admin-attention'
import type { JobName, JobRun, JobRunStatus } from '../../../server/utils/job-run-ledger'

const TODAY = '2026-03-10'
const DAYS = { today: TODAY, tomorrow: '2026-03-11' }
const tenantId = '11111111-1111-1111-1111-111111111111' as TenantId
const NOW = new Date('2026-03-10T12:00:00Z')

type Leg = Parameters<typeof countDeliveryWork>[0][number]
const leg = (overrides: Partial<Leg>): Leg => ({
  day: TODAY,
  confirmed: true,
  outsideZone: true,
  fee: { amount: 1500, currency: 'EUR' },
  feeAttested: false,
  phoneConfirmation: { agreedTime: null, confirmedAt: NOW },
  ...overrides,
})

describe('countDeliveryWork (#315, S-29)', () => {
  it('counts a leg today or tomorrow nobody has confirmed by phone yet (D-80)', () => {
    const legs = [
      leg({ day: TODAY, phoneConfirmation: null }),
      leg({ day: '2026-03-11', phoneConfirmation: null, outsideZone: false }),
      leg({ day: '2026-03-12', phoneConfirmation: null }),
      leg({ day: TODAY }),
    ]
    expect(countDeliveryWork(legs, DAYS).toCall).toBe(2)
  })

  it('counts an outside-zone leg with no price yet, on any day ahead', () => {
    expect(countDeliveryWork([leg({ day: '2026-03-20', fee: null })], DAYS)).toMatchObject({
      unpriced: 1,
      feeToAttest: 0,
    })
  })

  it("counts today's priced outside-zone leg whose driver's fee is not attested", () => {
    expect(countDeliveryWork([leg({})], DAYS)).toMatchObject({ unpriced: 0, feeToAttest: 1 })
  })

  it('does not count a fee to attest before its day', () => {
    expect(countDeliveryWork([leg({ day: '2026-03-11' })], DAYS).feeToAttest).toBe(0)
  })

  it('does not count an attested fee, a fee included in the service, or an in-zone leg', () => {
    const legs = [
      leg({ feeAttested: true }),
      leg({ fee: { amount: 0, currency: 'EUR' } }),
      leg({ outsideZone: false, fee: null }),
    ]
    expect(countDeliveryWork(legs, DAYS)).toMatchObject({ unpriced: 0, feeToAttest: 0 })
  })

  it('does not count an unconfirmed group — it waits on the Customer, not the Operator', () => {
    expect(
      countDeliveryWork([leg({ confirmed: false, fee: null, phoneConfirmation: null })], DAYS),
    ).toEqual({ unpriced: 0, feeToAttest: 0, toCall: 0 })
  })
})

function run(jobName: JobName, outcome: JobRun['outcome'], startedAt: Date): JobRun {
  return {
    id: 1,
    tenantId,
    jobName,
    startedAt,
    finishedAt: startedAt,
    outcome,
    processedCount: 0,
    errorMessage: outcome === 'failure' ? 'boom' : null,
  }
}

function status(
  jobName: JobName,
  latest: JobRun | null,
  latestOk: JobRun | null = latest,
): JobRunStatus {
  return { jobName, latestRun: latest, latestSuccessfulRun: latestOk }
}

const hoursAgo = (hours: number) => new Date(NOW.getTime() - hours * 3_600_000)

const healthy = (): JobRunStatus[] => [
  status('evidence_erasure', run('evidence_erasure', 'success', hoursAgo(9))),
  status('database_backup', run('database_backup', 'success', hoursAgo(9))),
  status('expiry_sweep', run('expiry_sweep', 'success', hoursAgo(1))),
]

describe('isErasureStale / systemNeedsAttention (#315, S-21, D-41)', () => {
  it('is quiet when every job last succeeded and the erasure ran within 26 h', () => {
    expect(isErasureStale(healthy(), NOW)).toBe(false)
    expect(systemNeedsAttention(healthy(), NOW)).toBe(false)
  })

  it('treats an erasure older than 26 h, or one that never succeeded, as stale', () => {
    const late = [status('evidence_erasure', run('evidence_erasure', 'success', hoursAgo(27)))]
    expect(isErasureStale(late, NOW)).toBe(true)
    expect(isErasureStale([status('evidence_erasure', null)], NOW)).toBe(true)
    expect(
      isErasureStale(
        [status('evidence_erasure', run('evidence_erasure', 'success', hoursAgo(25)))],
        NOW,
      ),
    ).toBe(false)
  })

  it('flags a job whose last run failed', () => {
    const statuses = [
      ...healthy(),
      status('expiry_sweep', run('expiry_sweep', 'failure', hoursAgo(1)), null),
    ]
    expect(systemNeedsAttention(statuses, NOW)).toBe(true)
  })

  it('flags a backup that has never run', () => {
    const statuses = healthy().map((s) =>
      s.jobName === 'database_backup' ? status('database_backup', null) : s,
    )
    expect(systemNeedsAttention(statuses, NOW)).toBe(true)
  })

  it('does not flag another job that has simply never run', () => {
    expect(systemNeedsAttention([...healthy(), status('customer_erasure', null)], NOW)).toBe(false)
  })
})
