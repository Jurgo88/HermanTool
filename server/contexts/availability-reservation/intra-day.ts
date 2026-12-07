// Hourly rental inside one day (D-67, D-76; issue #287): the Tenant's
// opening hours and the rules an intra-day RentalPeriod must meet, and the
// read side that lists which start and end times are free.
//
// Date and time arithmetic stays in this context (D-12, D-51): the page
// receives the bookable times as "HH:MM" text and never computes one.
import {
  SLOT_MINUTES,
  SLOTS_PER_DAY,
  formatClockMinute,
  isIntraDay,
  validateRentalPeriod,
  weekdayOf,
  type RentalPeriod,
} from './rental-period'
import { AvailabilityReservationError } from './types'

// ISO weekday (Monday 1 … Sunday 7) to the hours the Tenant is open, in
// minutes from midnight. A missing or null weekday is closed.
export type OpeningHours = Partial<
  Record<1 | 2 | 3 | 4 | 5 | 6 | 7, { open: number; close: number } | null>
>

export interface IntraDayPolicy {
  openingHours: OpeningHours
  // D-67: kept free after each hourly Reservation (Tenant setting, 30 min).
  bufferMinutes: number
  // D-76: the shortest hourly Reservation (owner, 7 Dec 2026: 1 hour).
  minMinutes: number
}

export class InvalidOpeningHoursError extends AvailabilityReservationError {
  constructor(detail: string) {
    super(`Opening hours are invalid: ${detail}`)
  }
}

// The intra-day period is outside the day's opening hours, shorter than the
// minimum, or already begun. Answered as a 400 with this code.
export class IntraDayPeriodNotBookableError extends AvailabilityReservationError {
  constructor(
    readonly reason:
      | 'closed'
      | 'outside_opening_hours'
      | 'too_short'
      | 'in_past'
      | 'not_offered'
      // D-76: hourly rentals are picked up on site, paid on site.
      | 'delivery_not_offered'
      | 'online_payment_not_offered',
  ) {
    super(`The intra-day RentalPeriod cannot be booked: ${reason}.`)
  }
}

const WEEKDAYS = [1, 2, 3, 4, 5, 6, 7] as const

// Opening hours as the Tenant sets them in admin: each open day one
// interval on 30-minute steps inside the day.
export function assertValidOpeningHours(hours: OpeningHours): void {
  for (const key of Object.keys(hours)) {
    if (!WEEKDAYS.includes(Number(key) as (typeof WEEKDAYS)[number])) {
      throw new InvalidOpeningHoursError(`unknown weekday ${key}`)
    }
  }
  for (const weekday of WEEKDAYS) {
    const day = hours[weekday]
    if (!day) continue
    const { open, close } = day
    for (const m of [open, close]) {
      if (!Number.isInteger(m) || m < 0 || m > 24 * 60 || m % SLOT_MINUTES !== 0) {
        throw new InvalidOpeningHoursError(`weekday ${weekday} has a time off the 30-minute steps`)
      }
    }
    if (open >= close)
      throw new InvalidOpeningHoursError(`weekday ${weekday} closes before it opens`)
  }
}

export function openingHoursOn(
  hours: OpeningHours,
  day: string,
): { open: number; close: number } | null {
  return hours[weekdayOf(day) as (typeof WEEKDAYS)[number]] ?? null
}

// D-67, D-76: an intra-day period lies inside the day's opening hours, lasts
// at least the minimum and has not begun. `today` and `nowMinute` are the
// Tenant's wall clock.
export function assertIntraDayBookable(
  period: RentalPeriod,
  policy: IntraDayPolicy,
  clock: { today: string; nowMinute: number },
): void {
  validateRentalPeriod(period)
  if (!isIntraDay(period)) return
  const hours = openingHoursOn(policy.openingHours, period.startDay)
  if (!hours) throw new IntraDayPeriodNotBookableError('closed')
  if (period.startMinute < hours.open || period.endMinute > hours.close) {
    throw new IntraDayPeriodNotBookableError('outside_opening_hours')
  }
  if (period.endMinute - period.startMinute < policy.minMinutes) {
    throw new IntraDayPeriodNotBookableError('too_short')
  }
  if (
    period.startDay < clock.today ||
    (period.startDay === clock.today && period.startMinute < clock.nowMinute)
  ) {
    throw new IntraDayPeriodNotBookableError('in_past')
  }
}

// One active intra-day Reservation on a day, as the read side needs it.
export interface IntraDayHold {
  startMinute: number
  holdEndMinute: number
}

// D-76 read side: how many units are in use in each slot of a day — every
// active day Reservation uses all slots, each intra-day one the slots up to
// its hold end. Mirrors what the holds counter would hold; display only.
export function slotUsage(dayReservations: number, intraDay: IntraDayHold[]): number[] {
  const usage = Array.from({ length: SLOTS_PER_DAY }, () => dayReservations)
  for (const hold of intraDay) {
    for (let m = hold.startMinute; m < hold.holdEndMinute; m += SLOT_MINUTES) {
      usage[m / SLOT_MINUTES]! += 1
    }
  }
  return usage
}

export interface BookableStart {
  start: string
  ends: string[]
}

// D-67, D-76: the start times, and for each the end times, that a new
// intra-day Reservation could take on `day`: inside opening hours, at least
// the minimum long, not begun, and with a free unit in every slot from the
// start to the end plus the buffer.
export function bookableIntraDayTimes(params: {
  day: string
  policy: IntraDayPolicy
  pool: number
  usage: number[]
  clock: { today: string; nowMinute: number }
}): BookableStart[] {
  const { day, policy, pool, usage, clock } = params
  const hours = openingHoursOn(policy.openingHours, day)
  if (!hours || day < clock.today) return []
  const free = (slot: number) => slot >= SLOTS_PER_DAY || pool - (usage[slot] ?? 0) > 0
  const earliest =
    day === clock.today
      ? Math.max(hours.open, Math.ceil(clock.nowMinute / SLOT_MINUTES) * SLOT_MINUTES)
      : hours.open

  const starts: BookableStart[] = []
  for (let start = earliest; start + policy.minMinutes <= hours.close; start += SLOT_MINUTES) {
    const ends: string[] = []
    // Every slot of the rental itself must be free (the first taken one ends
    // the search); the buffer must be free too, but only counts up to midnight.
    for (let end = start + SLOT_MINUTES; end <= hours.close; end += SLOT_MINUTES) {
      if (!free((end - SLOT_MINUTES) / SLOT_MINUTES)) break
      if (end - start < policy.minMinutes) continue
      const holdEnd = Math.min(24 * 60, end + policy.bufferMinutes)
      let bufferFree = true
      for (let m = end; m < holdEnd; m += SLOT_MINUTES) {
        if (!free(m / SLOT_MINUTES)) {
          bufferFree = false
          break
        }
      }
      if (bufferFree) ends.push(formatClockMinute(end))
    }
    if (ends.length > 0) starts.push({ start: formatClockMinute(start), ends })
  }
  return starts
}

// D-76 read side for a day calendar: a day Reservation needs a free unit in
// every slot, so a day's availability for one is the pool less its busiest
// slot.
export function availableForDayRental(pool: number, usage: number[]): number {
  return Math.max(0, pool - Math.max(0, ...usage))
}
