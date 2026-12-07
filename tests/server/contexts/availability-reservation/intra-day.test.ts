// Hourly rental inside one day (D-67, D-76; #287): the intra-day
// RentalPeriod, the slot holds that keep D-08 for overlapping intervals,
// and the read side that lists bookable times.
import { beforeEach, describe, expect, it } from 'vitest'
import type { TenantId } from '../../../../server/contexts/_shared'
import {
  InvalidRentalPeriodError,
  heldSlotsByDay,
  holdEndMinuteOf,
  parseClockMinute,
  formatClockMinute,
  validateRentalPeriod,
} from '../../../../server/contexts/availability-reservation/rental-period'
import {
  InvalidOpeningHoursError,
  assertIntraDayBookable,
  assertValidOpeningHours,
  bookableIntraDayTimes,
  slotUsage,
  type IntraDayPeriodNotBookableError,
  type IntraDayPolicy,
} from '../../../../server/contexts/availability-reservation/intra-day'
import { AssetTypeUnavailableError } from '../../../../server/contexts/availability-reservation/types'
import {
  cancelReservation,
  checkoutReservationGroup,
  confirmReservationGroup,
  getAvailableCountsForPeriod,
  getBookableIntraDayTimes,
} from '../../../../server/contexts/availability-reservation/reservation'
import {
  createFakeAvailabilityReservationRepository,
  type FakeAvailabilityReservationRepository,
} from './fake-repository'

const tenantA = '11111111-1111-1111-1111-111111111111' as TenantId
const DRILL = 1
const h = (hour: number, minute = 0) => hour * 60 + minute
// 2026-12-14 is a Monday, 2026-12-19 a Saturday, 2026-12-20 a Sunday.
const MONDAY = '2026-12-14'
const SATURDAY = '2026-12-19'
const SUNDAY = '2026-12-20'

const policy: IntraDayPolicy = {
  openingHours: {
    1: { open: h(7), close: h(17) },
    2: { open: h(7), close: h(17) },
    3: { open: h(7), close: h(17) },
    4: { open: h(7), close: h(17) },
    5: { open: h(7), close: h(17) },
    6: { open: h(8), close: h(12) },
    7: null,
  },
  bufferMinutes: 30,
  minMinutes: 60,
}
const clock = { today: '2026-12-07', nowMinute: h(12, 26) }
const intraDay = { bufferMinutes: 30 }
const hourly = (startMinute: number, endMinute: number, day = MONDAY) => ({
  startDay: day,
  endDay: day,
  startMinute,
  endMinute,
})

describe('intra-day RentalPeriod (D-67)', () => {
  it('is one day, on 30-minute steps, start before end, at most midnight', () => {
    expect(() => validateRentalPeriod(hourly(h(9), h(11)))).not.toThrow()
    expect(() => validateRentalPeriod(hourly(h(9), h(24)))).not.toThrow()
    for (const bad of [
      { startDay: MONDAY, endDay: '2026-12-15', startMinute: h(9), endMinute: h(11) },
      hourly(h(9, 15), h(11)),
      hourly(h(11), h(11)),
      hourly(h(12), h(11)),
      hourly(h(9), h(24, 30)),
      { startDay: MONDAY, endDay: MONDAY, startMinute: h(9) },
    ]) {
      expect(() => validateRentalPeriod(bad), JSON.stringify(bad)).toThrow(InvalidRentalPeriodError)
    }
  })

  it('holds its slots up to the end plus the buffer; a day period holds all 48 (D-76, D-09)', () => {
    expect(holdEndMinuteOf(hourly(h(9), h(11)), 30)).toBe(h(11, 30))
    expect(holdEndMinuteOf(hourly(h(23), h(24)), 30)).toBe(h(24))
    expect(holdEndMinuteOf({ startDay: MONDAY, endDay: MONDAY }, 30)).toBeNull()
    expect(heldSlotsByDay(hourly(h(9), h(11)), h(11, 30))).toEqual([
      { day: MONDAY, slots: [18, 19, 20, 21, 22] },
    ])
    const day = heldSlotsByDay({ startDay: MONDAY, endDay: '2026-12-15' }, null)
    expect(day.map((d) => [d.day, d.slots.length])).toEqual([
      [MONDAY, 48],
      ['2026-12-15', 48],
    ])
  })

  it('writes and reads the clock as "HH:MM"', () => {
    expect(formatClockMinute(h(7, 30))).toBe('07:30')
    expect(parseClockMinute('17:00')).toBe(h(17))
    expect(parseClockMinute('24:00')).toBe(h(24))
    expect(parseClockMinute('7:30')).toBeNull()
    expect(parseClockMinute('24:30')).toBeNull()
  })
})

describe('opening hours and the bookable rule (D-67, D-76)', () => {
  it('accepts the owner hours and refuses hours off the steps or closing before opening', () => {
    expect(() => assertValidOpeningHours(policy.openingHours)).not.toThrow()
    expect(() => assertValidOpeningHours({ 1: { open: h(7, 15), close: h(17) } })).toThrow(
      InvalidOpeningHoursError,
    )
    expect(() => assertValidOpeningHours({ 1: { open: h(17), close: h(7) } })).toThrow(
      InvalidOpeningHoursError,
    )
    expect(() => assertValidOpeningHours({ 8: null } as never)).toThrow(InvalidOpeningHoursError)
  })

  it('refuses a closed day, times outside the hours, less than the minimum, and the past', () => {
    expect(() => assertIntraDayBookable(hourly(h(9), h(11)), policy, clock)).not.toThrow()
    const reason = (period: Parameters<typeof assertIntraDayBookable>[0], at = clock) => {
      try {
        assertIntraDayBookable(period, policy, at)
        return null
      } catch (err) {
        return (err as IntraDayPeriodNotBookableError).reason
      }
    }
    expect(reason(hourly(h(9), h(11), SUNDAY))).toBe('closed')
    expect(reason(hourly(h(11), h(13), SATURDAY))).toBe('outside_opening_hours')
    expect(reason(hourly(h(6, 30), h(8)))).toBe('outside_opening_hours')
    expect(reason(hourly(h(9), h(9, 30)))).toBe('too_short')
    expect(reason(hourly(h(9), h(11)), { today: MONDAY, nowMinute: h(9, 10) })).toBe('in_past')
    expect(reason(hourly(h(9), h(11)), { today: '2026-12-15', nowMinute: h(8) })).toBe('in_past')
  })
})

describe('bookable times (D-76 read side)', () => {
  const times = (usage: number[], day = MONDAY, pool = 1, at = clock) =>
    bookableIntraDayTimes({ day, policy, pool, usage, clock: at })

  it('offers every start from opening, each with ends from the minimum to closing', () => {
    const starts = times(slotUsage(0, []))
    expect(starts[0]).toEqual({
      start: '07:00',
      ends: Array.from({ length: 19 }, (_, i) => formatClockMinute(h(8) + i * 30)),
    })
    expect(starts.at(-1)).toEqual({ start: '16:00', ends: ['17:00'] })
    expect(times(slotUsage(0, []), SUNDAY)).toEqual([])
  })

  it('keeps an existing rental and its buffer free, and counts the buffer of a new one', () => {
    // 10:00–12:00 held to 12:30 on a pool of one.
    const usage = slotUsage(0, [{ startMinute: h(10), holdEndMinute: h(12, 30) }])
    const starts = times(usage)
    const at = (start: string) => starts.find((s) => s.start === start)?.ends ?? []
    // A start at 08:00 must end by 09:30 so its buffer clears 10:00.
    expect(at('08:00')).toEqual(['09:00', '09:30'])
    expect(at('09:00')).toEqual([])
    expect(at('10:00')).toEqual([])
    expect(at('12:30')[0]).toBe('13:30')
    // A second unit makes the same times free again.
    expect(times(usage, MONDAY, 2).find((s) => s.start === '10:00')?.ends[0]).toBe('11:00')
  })

  it('offers nothing on a day a day rental takes, and no start already begun today', () => {
    expect(times(slotUsage(1, []))).toEqual([])
    const today = times(slotUsage(0, []), MONDAY, 1, { today: MONDAY, nowMinute: h(12, 10) })
    expect(today[0]!.start).toBe('12:30')
  })
})

describe('slot holds keep D-08 for intervals (D-76, D-33)', () => {
  let repo: FakeAvailabilityReservationRepository

  beforeEach(() => {
    repo = createFakeAvailabilityReservationRepository()
    repo.seedCapacity(DRILL, 1)
  })

  const book = (period: ReturnType<typeof hourly> | { startDay: string; endDay: string }) =>
    checkoutReservationGroup(repo, {
      tenantId: tenantA,
      lines: [{ assetTypeId: DRILL, period }],
      intraDay,
      paymentMethod: 'on_site',
    })

  it('lets two hourly rentals of one unit share a day when they and the buffer do not overlap', async () => {
    const [first] = (await book(hourly(h(8), h(10)))).reservations
    expect(first!.holdEndMinute).toBe(h(10, 30))
    await expect(book(hourly(h(10, 30), h(12)))).resolves.toBeDefined()
    expect(repo.getSlotHeldCount(tenantA, DRILL, MONDAY, 20)).toBe(1) // 10:00 buffer
    expect(repo.getSlotHeldCount(tenantA, DRILL, MONDAY, 21)).toBe(1) // 10:30 second
    expect(repo.getSlotHeldCount(tenantA, DRILL, MONDAY, 26)).toBe(0) // 13:00
  })

  it('refuses an hourly rental inside another one or its buffer', async () => {
    await book(hourly(h(8), h(10)))
    await expect(book(hourly(h(9), h(11)))).rejects.toThrow(AssetTypeUnavailableError)
    await expect(book(hourly(h(10), h(11)))).rejects.toThrow(AssetTypeUnavailableError)
  })

  it('refuses a day rental on a day an hourly one holds, and the other way round', async () => {
    await book(hourly(h(8), h(10)))
    await expect(book({ startDay: MONDAY, endDay: '2026-12-15' })).rejects.toThrow(
      AssetTypeUnavailableError,
    )
    await book({ startDay: '2026-12-15', endDay: '2026-12-16' })
    await expect(book(hourly(h(14), h(16), '2026-12-15'))).rejects.toThrow(
      AssetTypeUnavailableError,
    )
  })

  it('takes nothing when an intra-day line cannot be held (atomic checkout)', async () => {
    await book(hourly(h(12), h(14)))
    await expect(
      checkoutReservationGroup(repo, {
        tenantId: tenantA,
        lines: [
          { assetTypeId: DRILL, period: hourly(h(8), h(10), '2026-12-15') },
          { assetTypeId: DRILL, period: hourly(h(13), h(15)) },
        ],
        intraDay,
      }),
    ).rejects.toThrow(AssetTypeUnavailableError)
    expect(repo.getHeldCount(tenantA, DRILL, '2026-12-15')).toBe(0)
  })

  it('releases exactly its slots on cancel, and re-acquires them on a late confirmation', async () => {
    const { group, reservations } = await book(hourly(h(8), h(10)))
    await cancelReservation(repo, { tenantId: tenantA, reservationId: reservations[0]!.id })
    expect(repo.getHeldCount(tenantA, DRILL, MONDAY)).toBe(0)

    const second = await book(hourly(h(9), h(11)))
    expect(second.group.id).not.toBe(group.id)
    // Lapse the window, then confirm: the same slots are taken again.
    const [held] = second.reservations
    // The fake hands back the stored Date, so this lapses the window.
    ;(await repo.getReservation(tenantA, held!.id))!.pendingExpiresAt.setTime(Date.now() - 1000)
    await confirmReservationGroup(repo, { tenantId: tenantA, reservationGroupId: second.group.id })
    expect(repo.getSlotHeldCount(tenantA, DRILL, MONDAY, 18)).toBe(1)
    expect(repo.getSlotHeldCount(tenantA, DRILL, MONDAY, 22)).toBe(1) // buffer 11:00
    expect(repo.getSlotHeldCount(tenantA, DRILL, MONDAY, 23)).toBe(0)
  })

  it('needs the intra-day policy for an intra-day line', async () => {
    await expect(
      checkoutReservationGroup(repo, {
        tenantId: tenantA,
        lines: [{ assetTypeId: DRILL, period: hourly(h(8), h(10)) }],
      }),
    ).rejects.toThrow(/intra-day checkout policy/)
  })

  it('shows a day as free for a day rental only when no slot is taken, and lists the free times', async () => {
    await book(hourly(h(8), h(10)))
    const [day] = await getAvailableCountsForPeriod(repo, repo.readRentablePoolCount, {
      tenantId: tenantA,
      assetTypeId: DRILL,
      period: { startDay: MONDAY, endDay: MONDAY },
    })
    expect(day!.available).toBe(0)
    const [later] = await getAvailableCountsForPeriod(repo, repo.readRentablePoolCount, {
      tenantId: tenantA,
      assetTypeId: DRILL,
      period: hourly(h(13), h(15)),
    })
    expect(later!.available).toBe(1)

    const starts = await getBookableIntraDayTimes(repo, repo.readRentablePoolCount, {
      tenantId: tenantA,
      assetTypeId: DRILL,
      day: MONDAY,
      policy,
      clock,
    })
    expect(starts.find((s) => s.start === '07:00')).toBeUndefined()
    expect(starts[0]).toMatchObject({ start: '10:30' })
  })
})
