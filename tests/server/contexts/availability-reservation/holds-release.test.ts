// D-84 (supersedes D-09; #343): an early return releases the rest of the
// Reservation's holds — and never more than it still holds (D-08, D-33).
import { beforeEach, describe, expect, it } from 'vitest'
import type { TenantId } from '../../../../server/contexts/_shared'
import {
  holdsReleaseAt,
  remainingHeldSlotsByDay,
  slotsFreedByRelease,
} from '../../../../server/contexts/availability-reservation/rental-period'
import {
  cancelReservation,
  checkoutReservationGroup,
  confirmReservationGroup,
  getAvailableCountsForPeriod,
  recordTermsAcceptance,
  releaseRemainingHolds,
} from '../../../../server/contexts/availability-reservation/reservation'
import { AssetTypeUnavailableError } from '../../../../server/contexts/availability-reservation/types'
import {
  createFakeAvailabilityReservationRepository,
  type FakeAvailabilityReservationRepository,
} from './fake-repository'

const tenantA = '11111111-1111-1111-1111-111111111111' as TenantId
const HAMMER = 1
const period = { startDay: '2026-03-05', endDay: '2026-03-07' }
// 6 March 13:10 in Bratislava (UTC+1): released from the 13:30 slot.
const midAfternoon = new Date('2026-03-06T12:10:00.000Z')

describe('remainingHeldSlotsByDay / holdsReleaseAt / slotsFreedByRelease (D-84)', () => {
  it('rounds the release point up to the next slot, in the Tenant timezone', () => {
    expect(holdsReleaseAt(midAfternoon)).toEqual({ day: '2026-03-06', minute: 810 })
    expect(holdsReleaseAt(new Date('2026-03-06T12:30:00.000Z'))).toEqual({
      day: '2026-03-06',
      minute: 810,
    })
    // 23:45 local keeps the whole day held and frees only later days.
    expect(holdsReleaseAt(new Date('2026-03-06T22:45:00.000Z'))).toEqual({
      day: '2026-03-06',
      minute: 1440,
    })
  })

  it('keeps every slot before the release point and drops everything from it on', () => {
    const remaining = remainingHeldSlotsByDay(period, null, { day: '2026-03-06', minute: 810 })
    expect(remaining.map((d) => [d.day, d.slots.length])).toEqual([
      ['2026-03-05', 48],
      ['2026-03-06', 27],
    ])
    expect(remaining[1]!.slots.at(-1)).toBe(26)
  })

  it('cuts an intra-day hold at the release point', () => {
    const hourly = {
      startDay: '2026-03-06',
      endDay: '2026-03-06',
      startMinute: 540,
      endMinute: 900,
    }
    expect(remainingHeldSlotsByDay(hourly, 930, { day: '2026-03-06', minute: 720 })).toEqual([
      { day: '2026-03-06', slots: [18, 19, 20, 21, 22, 23] },
    ])
  })

  it('frees nothing once the period is over', () => {
    expect(slotsFreedByRelease(period, null, null, { day: '2026-03-08', minute: 540 })).toEqual([])
  })
})

describe('releaseRemainingHolds (D-84)', () => {
  let repo: FakeAvailabilityReservationRepository
  let reservationId: number

  async function confirmedDayReservation(p = period) {
    const { group, reservations } = await checkoutReservationGroup(repo, {
      tenantId: tenantA,
      lines: [{ assetTypeId: HAMMER, period: p }],
    })
    await recordTermsAcceptance(repo, {
      tenantId: tenantA,
      reservationGroupId: group.id,
      termsVersion: 'v1',
    })
    await confirmReservationGroup(repo, { tenantId: tenantA, reservationGroupId: group.id })
    return reservations[0]!.id
  }

  beforeEach(async () => {
    repo = createFakeAvailabilityReservationRepository()
    repo.seedCapacity(HAMMER, 1)
    reservationId = await confirmedDayReservation()
  })

  it('frees the rest of the period for another Customer, never what is still held (D-08)', async () => {
    await expect(
      confirmedDayReservation({ startDay: '2026-03-07', endDay: '2026-03-07' }),
    ).rejects.toThrow(AssetTypeUnavailableError)

    const release = await releaseRemainingHolds(repo, {
      tenantId: tenantA,
      reservationId,
      now: midAfternoon,
    })
    expect(release).toEqual({ day: '2026-03-06', minute: 810 })

    // The next day is free again …
    await confirmedDayReservation({ startDay: '2026-03-07', endDay: '2026-03-07' })
    // … the afternoon is free for an hourly rental …
    await checkoutReservationGroup(repo, {
      tenantId: tenantA,
      lines: [
        {
          assetTypeId: HAMMER,
          period: {
            startDay: '2026-03-06',
            endDay: '2026-03-06',
            startMinute: 840,
            endMinute: 960,
          },
        },
      ],
      intraDay: { bufferMinutes: 30 },
    })
    // … but the morning of the return day is still the first Customer's.
    await expect(
      checkoutReservationGroup(repo, {
        tenantId: tenantA,
        lines: [
          {
            assetTypeId: HAMMER,
            period: {
              startDay: '2026-03-06',
              endDay: '2026-03-06',
              startMinute: 720,
              endMinute: 780,
            },
          },
        ],
        intraDay: { bufferMinutes: 30 },
      }),
    ).rejects.toThrow(AssetTypeUnavailableError)
  })

  it('shows the released days in the calendar read (FR-03)', async () => {
    await releaseRemainingHolds(repo, { tenantId: tenantA, reservationId, now: midAfternoon })

    const counts = await getAvailableCountsForPeriod(repo, repo.readRentablePoolCount, {
      tenantId: tenantA,
      assetTypeId: HAMMER,
      period: { startDay: '2026-03-05', endDay: '2026-03-07' },
    })
    // A day rental needs the whole day: the 6th still has its morning held.
    expect(counts).toEqual([
      { day: '2026-03-05', available: 0 },
      { day: '2026-03-06', available: 0 },
      { day: '2026-03-07', available: 1 },
    ])
    const afternoon = await getAvailableCountsForPeriod(repo, repo.readRentablePoolCount, {
      tenantId: tenantA,
      assetTypeId: HAMMER,
      period: { startDay: '2026-03-06', endDay: '2026-03-06', startMinute: 840, endMinute: 960 },
    })
    expect(afternoon).toEqual([{ day: '2026-03-06', available: 1 }])
  })

  it('releases once: a retry changes nothing', async () => {
    await releaseRemainingHolds(repo, { tenantId: tenantA, reservationId, now: midAfternoon })
    await confirmedDayReservation({ startDay: '2026-03-07', endDay: '2026-03-07' })

    const again = await releaseRemainingHolds(repo, {
      tenantId: tenantA,
      reservationId,
      now: new Date('2026-03-06T15:00:00.000Z'),
    })
    expect(again).toBeNull()
    expect(repo.getHeldCount(tenantA, HAMMER, '2026-03-07')).toBe(1)
    expect(repo.getSlotHeldCount(tenantA, HAMMER, '2026-03-06', 26)).toBe(1)
  })

  it("a cancellation after a release gives back only what is still held, never another Reservation's hold (D-08)", async () => {
    await releaseRemainingHolds(repo, { tenantId: tenantA, reservationId, now: midAfternoon })
    await confirmedDayReservation({ startDay: '2026-03-07', endDay: '2026-03-07' })

    await cancelReservation(repo, { tenantId: tenantA, reservationId })

    expect(repo.getHeldCount(tenantA, HAMMER, '2026-03-05')).toBe(0)
    expect(repo.getSlotHeldCount(tenantA, HAMMER, '2026-03-06', 26)).toBe(0)
    // The other Customer's day is untouched.
    expect(repo.getHeldCount(tenantA, HAMMER, '2026-03-07')).toBe(1)
  })

  it('releases nothing and records nothing once the period is over', async () => {
    const release = await releaseRemainingHolds(repo, {
      tenantId: tenantA,
      reservationId,
      now: new Date('2026-03-08T09:00:00.000Z'),
    })
    expect(release).toBeNull()
    expect((await repo.getReservation(tenantA, reservationId))?.holdsReleasedFrom).toBeNull()
    expect(repo.getHeldCount(tenantA, HAMMER, '2026-03-07')).toBe(1)
  })

  it('releases nothing for a Reservation that is not Confirmed', async () => {
    const { reservations } = await checkoutReservationGroup(repo, {
      tenantId: tenantA,
      lines: [{ assetTypeId: HAMMER, period: { startDay: '2026-03-10', endDay: '2026-03-11' } }],
    })
    const release = await releaseRemainingHolds(repo, {
      tenantId: tenantA,
      reservationId: reservations[0]!.id,
      now: new Date('2026-03-10T09:00:00.000Z'),
    })
    expect(release).toBeNull()
    expect(repo.getHeldCount(tenantA, HAMMER, '2026-03-11')).toBe(1)
  })
})
