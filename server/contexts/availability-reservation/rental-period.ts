// RentalPeriod (D-12, Part 1 §6 Ubiquitous Language): a closed interval of
// whole calendar days, inclusive of both endpoints (A-05) — 5-7 March is
// three RentalDays and the Asset is due back on the 7th.
//
// D-12 does not add a `rentalGranularity` property; instead it obliges a
// discipline: RentalPeriod owns its own arithmetic, and no other context
// (and no other file within this one) subtracts or enumerates its days
// directly. This is the one place that discipline lives.
const DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/
const MS_PER_DAY = 24 * 60 * 60 * 1000

export interface RentalPeriod {
  startDay: string // 'YYYY-MM-DD', UTC calendar day — see A-04 (single local timezone, DST mostly ignored)
  endDay: string
  // D-67, D-76: the intra-day form. Both set or both absent; when set, the
  // period is one day (startDay = endDay) and these are the Tenant's wall
  // clock in minutes from midnight, on 30-minute steps, start < end <= 1440.
  // A wall-clock interval inside opening hours never meets a DST change
  // (those happen at night), so no zone arithmetic is needed for it.
  startMinute?: number
  endMinute?: number
}

// D-76: the D-33 holds counter's unit. A day has 48 slots of 30 minutes.
export const SLOT_MINUTES = 30
export const SLOTS_PER_DAY = (24 * 60) / SLOT_MINUTES
const MINUTES_PER_DAY = 24 * 60

export class InvalidRentalPeriodError extends Error {
  constructor(period: RentalPeriod) {
    super(
      `RentalPeriod ${period.startDay}..${period.endDay} is invalid: both days must be real ` +
        `calendar dates (YYYY-MM-DD) and endDay must not be before startDay (A-05).`,
    )
    this.name = new.target.name
  }
}

// Formats a Postgres `date` value (postgres.js returns these as JS Date
// objects at UTC midnight) back into the 'YYYY-MM-DD' form used
// throughout this context's domain layer — the inverse of parseDay.
export function formatRentalDay(date: Date): string {
  return date.toISOString().slice(0, 10)
}

// Rejects malformed strings and calendar dates that don't round-trip
// (e.g. '2026-02-30', which JS's Date silently rolls over to March 2
// rather than rejecting).
function parseDay(day: string): Date | null {
  if (!DAY_PATTERN.test(day)) return null
  const date = new Date(`${day}T00:00:00.000Z`)
  if (Number.isNaN(date.getTime())) return null
  return formatRentalDay(date) === day ? date : null
}

export function validateRentalPeriod(period: RentalPeriod): void {
  const start = parseDay(period.startDay)
  const end = parseDay(period.endDay)
  if (!start || !end || end.getTime() < start.getTime()) {
    throw new InvalidRentalPeriodError(period)
  }
  const { startMinute, endMinute } = period
  if (startMinute === undefined && endMinute === undefined) return
  const onStep = (m: number | undefined): m is number =>
    m !== undefined && Number.isInteger(m) && m % SLOT_MINUTES === 0
  if (
    !onStep(startMinute) ||
    !onStep(endMinute) ||
    period.startDay !== period.endDay ||
    startMinute < 0 ||
    startMinute >= endMinute ||
    endMinute > MINUTES_PER_DAY
  ) {
    throw new InvalidRentalPeriodError(period)
  }
}

// D-67 (#289): whole minutes from one instant to a later one (negative when
// `to` is earlier). Instant arithmetic stays here (D-12).
export function wholeMinutesBetween(from: Date, to: Date): number {
  return Math.floor((to.getTime() - from.getTime()) / 60_000)
}

// D-77 (#289): how many days a span of minutes starts — 1 minute to 24 h is
// one, a minute more is two. Day arithmetic stays here (D-12).
export function startedDaysOfMinutes(minutes: number): number {
  return Math.ceil(minutes / MINUTES_PER_DAY)
}

// D-67: a RentalPeriod inside one day, with a start and an end time.
export function isIntraDay(
  period: RentalPeriod,
): period is RentalPeriod & { startMinute: number; endMinute: number } {
  return period.startMinute !== undefined && period.endMinute !== undefined
}

// D-67: the minutes an intra-day period lasts (0 for a day period).
export function intraDayLengthInMinutes(period: RentalPeriod): number {
  validateRentalPeriod(period)
  return isIntraDay(period) ? period.endMinute - period.startMinute : 0
}

// D-67, D-76: where an intra-day hold ends — the end plus the buffer, never
// past midnight. Day periods have none.
export function holdEndMinuteOf(period: RentalPeriod, bufferMinutes: number): number | null {
  validateRentalPeriod(period)
  if (!isIntraDay(period)) return null
  if (!Number.isInteger(bufferMinutes) || bufferMinutes < 0 || bufferMinutes % SLOT_MINUTES !== 0) {
    throw new InvalidRentalPeriodError(period)
  }
  return Math.min(MINUTES_PER_DAY, period.endMinute + bufferMinutes)
}

// D-76: the slots a Reservation holds, per day. A day period holds every
// slot of every day (D-09: a day return consumes the day). An intra-day one
// holds [startMinute, holdEndMinute).
export function heldSlotsByDay(
  period: RentalPeriod,
  holdEndMinute: number | null,
): { day: string; slots: number[] }[] {
  if (!isIntraDay(period)) {
    const all = Array.from({ length: SLOTS_PER_DAY }, (_, i) => i)
    return eachDayOfPeriod(period).map((day) => ({ day, slots: all }))
  }
  validateRentalPeriod(period)
  const end = holdEndMinute ?? period.endMinute
  const slots: number[] = []
  for (let m = period.startMinute; m < end; m += SLOT_MINUTES) slots.push(m / SLOT_MINUTES)
  return [{ day: period.startDay, slots }]
}

// D-84: the point from which a Reservation no longer holds capacity — on
// `day`, slots starting at or after `minute`, and every later day.
export interface HoldsRelease {
  day: string
  minute: number
}

// D-84: the slots a Reservation still holds, given where (if anywhere) its
// holds were released. The one derivation every read and every release of
// a Reservation's holds goes through, so a released slot is never counted
// or given back again (D-08, D-33). Days left with no slot are dropped.
export function remainingHeldSlotsByDay(
  period: RentalPeriod,
  holdEndMinute: number | null,
  released: HoldsRelease | null,
): { day: string; slots: number[] }[] {
  const held = heldSlotsByDay(period, holdEndMinute)
  if (!released) return held
  return held.flatMap(({ day, slots }) => {
    if (day < released.day) return [{ day, slots }]
    if (day > released.day) return []
    const kept = slots.filter((slot) => slot * SLOT_MINUTES < released.minute)
    return kept.length > 0 ? [{ day, slots: kept }] : []
  })
}

// D-84: the release point for an Asset back in the pool at `now` — the
// Tenant's today and the next slot boundary at or after now. The slot
// running at `now` stays held; a release at 23:45 starts at midnight (1440),
// which keeps all of today and frees only later days.
export function holdsReleaseAt(now: Date): HoldsRelease {
  return {
    day: todayRentalDay(now),
    minute: Math.ceil(tenantMinuteOfDay(now) / SLOT_MINUTES) * SLOT_MINUTES,
  }
}

// D-84: what releasing at `release` gives back — the slots held now that
// would no longer be held after it, per day. Empty when nothing is left.
export function slotsFreedByRelease(
  period: RentalPeriod,
  holdEndMinute: number | null,
  current: HoldsRelease | null,
  release: HoldsRelease,
): { day: string; slots: number[] }[] {
  const after = new Map(
    remainingHeldSlotsByDay(period, holdEndMinute, release).map(({ day, slots }) => [day, new Set(slots)]),
  )
  return remainingHeldSlotsByDay(period, holdEndMinute, current).flatMap(({ day, slots }) => {
    const kept = after.get(day)
    const freed = slots.filter((slot) => !kept?.has(slot))
    return freed.length > 0 ? [{ day, slots: freed }] : []
  })
}

// "HH:MM" for a minute of the day, and back. The browser never does this
// (D-51); the server sends and receives the clock text.
const CLOCK_PATTERN = /^([01]\d|2[0-4]):([0-5]\d)$/

export function formatClockMinute(minute: number): string {
  return `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`
}

export function parseClockMinute(clock: string): number | null {
  const match = CLOCK_PATTERN.exec(clock)
  if (!match) return null
  const minute = Number(match[1]) * 60 + Number(match[2])
  return minute <= MINUTES_PER_DAY ? minute : null
}

// The Tenant's wall-clock minute of the day at `now`.
export function tenantMinuteOfDay(now: Date = new Date()): number {
  const parts = Object.fromEntries(tenantClock.formatToParts(now).map((p) => [p.type, p.value]))
  return Number(parts.hour) * 60 + Number(parts.minute)
}

// A-05: inclusive of both endpoints. 5-7 March enumerates ['2026-03-05',
// '2026-03-06', '2026-03-07'] — the day D-09 says the Asset rejoins the
// pool (the 8th) is deliberately not included.
export function eachDayOfPeriod(period: RentalPeriod): string[] {
  validateRentalPeriod(period)
  const days: string[] = []
  let cursor = parseDay(period.startDay)!.getTime()
  const endTime = parseDay(period.endDay)!.getTime()
  while (cursor <= endTime) {
    days.push(formatRentalDay(new Date(cursor)))
    cursor += MS_PER_DAY
  }
  return days
}

// A-05: 5-7 March is three RentalDays.
export function rentalPeriodLengthInDays(period: RentalPeriod): number {
  return eachDayOfPeriod(period).length
}

// The RentalDay `days` after `day` (before it, when negative). Used to
// move a RentalPeriod as a whole (D-62's nearest joint periods) without
// any caller subtracting dates itself.
export function addRentalDays(day: string, days: number): string {
  const date = parseDay(day)
  if (!date) throw new InvalidRentalPeriodError({ startDay: day, endDay: day })
  return formatRentalDay(new Date(date.getTime() + days * MS_PER_DAY))
}

// The same-length RentalPeriod starting `days` later (earlier when negative).
export function shiftRentalPeriod(period: RentalPeriod, days: number): RentalPeriod {
  validateRentalPeriod(period)
  return { startDay: addRentalDays(period.startDay, days), endDay: addRentalDays(period.endDay, days) }
}

// A-04: one local timezone for the pilot Tenant. RentalDays are its
// calendar days, so "today" is the local date, never the UTC one.
export const TENANT_TIME_ZONE = 'Europe/Bratislava'
const MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/

export class InvalidMonthError extends Error {
  constructor(month: string) {
    super(`"${month}" is not a calendar month (YYYY-MM).`)
    this.name = new.target.name
  }
}

export function todayRentalDay(now: Date = new Date()): string {
  // en-CA formats as YYYY-MM-DD.
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: TENANT_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now)
}

export class InvalidLocalDateTimeError extends Error {
  constructor(local: string) {
    super(`"${local}" is not a time that exists in the Tenant's timezone (YYYY-MM-DDTHH:mm).`)
    this.name = new.target.name
  }
}

const LOCAL_DATE_TIME_PATTERN = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/

const tenantClock = new Intl.DateTimeFormat('en-GB', {
  timeZone: TENANT_TIME_ZONE,
  hourCycle: 'h23',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
})

// The Tenant's wall clock at `instant`, read back as if it were UTC, so two
// of them can be subtracted to give the zone's offset at that moment.
function tenantWallClockAsUtc(instant: number): number {
  const parts = Object.fromEntries(tenantClock.formatToParts(new Date(instant)).map((p) => [p.type, p.value]))
  return Date.UTC(
    Number(parts.year),
    Number(parts.month) - 1,
    Number(parts.day),
    Number(parts.hour),
    Number(parts.minute),
  )
}

// A time typed on the counter (<input type="datetime-local">, no offset) is
// the Tenant's wall clock (A-04). The server may run in another zone and the
// browser must not do this arithmetic (D-51), so it is resolved here. A
// wall-clock time that does not exist (the hour skipped when clocks go
// forward) is refused rather than silently moved; one that happens twice (the
// hour repeated when they go back) resolves to its first occurrence.
export function parseTenantLocalDateTime(local: string): Date {
  const match = LOCAL_DATE_TIME_PATTERN.exec(local)
  if (!match) throw new InvalidLocalDateTimeError(local)
  const [year, month, day, hour, minute] = match.slice(1).map(Number) as [number, number, number, number, number]
  const wall = Date.UTC(year, month - 1, day, hour, minute)
  // Date.UTC rolls 24:00, month 13 or 30 February over into another date, so
  // the typed parts must survive the round trip unchanged.
  const typed = new Date(wall)
  if (
    typed.getUTCFullYear() !== year ||
    typed.getUTCMonth() !== month - 1 ||
    typed.getUTCDate() !== day ||
    typed.getUTCHours() !== hour ||
    typed.getUTCMinutes() !== minute
  ) {
    throw new InvalidLocalDateTimeError(local)
  }

  let instant = wall - (tenantWallClockAsUtc(wall) - wall)
  instant = wall - (tenantWallClockAsUtc(instant) - instant)
  // Try the earlier of two candidates around a repeated hour.
  const earlier = instant - 60 * 60 * 1000
  if (tenantWallClockAsUtc(earlier) === wall) instant = earlier

  if (tenantWallClockAsUtc(instant) !== wall) throw new InvalidLocalDateTimeError(local)
  return new Date(instant)
}

export function monthOfDay(day: string): string {
  return day.slice(0, 7)
}

// D-63 statistics ask for whole months, whole years and the overlap of a
// RentalPeriod with a reporting range here, never by slicing dates.
export function periodOfMonth(month: string): RentalPeriod {
  const days = eachDayOfMonth(month)
  return { startDay: days[0]!, endDay: days.at(-1)! }
}

const YEAR_PATTERN = /^\d{4}$/

export function periodOfYear(year: string): RentalPeriod {
  if (!YEAR_PATTERN.test(year)) throw new InvalidMonthError(year)
  return { startDay: `${year}-01-01`, endDay: `${year}-12-31` }
}

// The RentalDays two periods share, or null when they share none.
export function intersectRentalPeriods(a: RentalPeriod, b: RentalPeriod): RentalPeriod | null {
  validateRentalPeriod(a)
  validateRentalPeriod(b)
  const startDay = a.startDay > b.startDay ? a.startDay : b.startDay
  const endDay = a.endDay < b.endDay ? a.endDay : b.endDay
  return startDay <= endDay ? { startDay, endDay } : null
}

function parseMonth(month: string): { year: number; monthIndex: number } {
  if (!MONTH_PATTERN.test(month)) throw new InvalidMonthError(month)
  return { year: Number(month.slice(0, 4)), monthIndex: Number(month.slice(5, 7)) - 1 }
}

export function eachDayOfMonth(month: string): string[] {
  const { year, monthIndex } = parseMonth(month)
  const lastDay = new Date(Date.UTC(year, monthIndex + 1, 0))
  return eachDayOfPeriod({ startDay: `${month}-01`, endDay: formatRentalDay(lastDay) })
}

export function shiftMonth(month: string, delta: number): string {
  const { year, monthIndex } = parseMonth(month)
  return formatRentalDay(new Date(Date.UTC(year, monthIndex + delta, 1))).slice(0, 7)
}

// ISO weekday: Monday 1 … Sunday 7, matching the Slovak calendar week.
export function weekdayOf(day: string): number {
  const date = parseDay(day)
  if (!date) throw new InvalidRentalPeriodError({ startDay: day, endDay: day })
  return ((date.getUTCDay() + 6) % 7) + 1
}
