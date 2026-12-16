// One formatting module (D-51; docs/design/interface-design-foundation.md
// §3 UI-D-09). Money, days and timestamps are never formatted in a
// component — this replaces the four private `toEuros` implementations
// (index.vue, checkout.vue, admin/catalog.vue, admin/counter.vue — UIF-02).
//
// Deliberately formatting only, never computing: `formatDay`/`formatDayRange`
// take an already-known `YYYY-MM-DD` RentalDay string and never derive
// "today" or add/subtract days — that's Availability & Reservation's job
// server-side. Fixing where "today" itself comes from (UIF-01's UTC bug
// in index.vue) is WP-4.1's job, not this module's.
export interface MonetaryAmountView {
  amount: number // minor units, e.g. cents
  currency: string
}

const LOCALE = 'sk-SK'
const TIME_ZONE = 'Europe/Bratislava'

// D-21: every amount carries its currency — this signature makes it
// impossible to format one without the other.
export function formatMoney({ amount, currency }: MonetaryAmountView): string {
  return new Intl.NumberFormat(LOCALE, { style: 'currency', currency }).format(amount / 100)
}

// A RentalDay is a pure calendar day with no time component (D-09) —
// parsed and formatted in UTC so the same string always renders the same
// digits regardless of the reader's own clock. Never use this for a real
// instant; see formatDateTime.
function parseRentalDay(isoDay: string): Date {
  return new Date(`${isoDay}T00:00:00.000Z`)
}

// D-64: what the AI provider bills, in millionths of its currency (USD).
// Shown with up to four decimals: a month of questions is often cents.
export function formatProviderCost({ microUnits, currency }: { microUnits: number; currency: string }): string {
  return new Intl.NumberFormat(LOCALE, {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 4,
  }).format(microUnits / 1_000_000)
}

export function formatDay(isoDay: string): string {
  return new Intl.DateTimeFormat(LOCALE, { day: 'numeric', month: 'numeric', year: 'numeric', timeZone: 'UTC' }).format(
    parseRentalDay(isoDay),
  )
}

// S-08 heading: "utorok 20. 10. 2026" for the counter's own day.
export function formatWeekdayDay(isoDay: string): string {
  return new Intl.DateTimeFormat(LOCALE, {
    weekday: 'long',
    day: 'numeric',
    month: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(parseRentalDay(isoDay))
}

// S-02 calendar title: "október 2026" for '2026-10' (D-58).
export function formatMonth(isoMonth: string): string {
  return new Intl.DateTimeFormat(LOCALE, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(
    parseRentalDay(`${isoMonth}-01`),
  )
}

// A chart's axis under a narrow bar: "nov" for '2026-11'; the full month
// is said in the bar's label.
export function formatMonthShort(isoMonth: string): string {
  return new Intl.DateTimeFormat(LOCALE, { month: 'short', timeZone: 'UTC' }).format(parseRentalDay(`${isoMonth}-01`))
}

// S-02 calendar cell: "5" for '2026-10-05'.
export function formatDayOfMonth(isoDay: string): string {
  return String(parseRentalDay(isoDay).getUTCDate())
}

// "12. – 14. 8. 2026" when the range shares a month and year (the common
// case for a short rental); falls back to two full dates otherwise.
export function formatDayRange(startIsoDay: string, endIsoDay: string): string {
  const start = parseRentalDay(startIsoDay)
  const end = parseRentalDay(endIsoDay)
  const sameMonthYear = start.getUTCFullYear() === end.getUTCFullYear() && start.getUTCMonth() === end.getUTCMonth()

  if (sameMonthYear) {
    // sk-SK's day-only format already appends its own "." (e.g. "12."),
    // so this does not add a second one.
    const startDay = new Intl.DateTimeFormat(LOCALE, { day: 'numeric', timeZone: 'UTC' }).format(start)
    return `${startDay} – ${formatDay(endIsoDay)}`
  }
  return `${formatDay(startIsoDay)} – ${formatDay(endIsoDay)}`
}

// D-67 (#288): a RentalPeriod as anyone sends it — the server's view
// (startMinute/endMinute, minutes from midnight) or the draft's
// (startTime/endTime, "HH:MM"). An intra-day one reads "14. 12. 2026,
// 9:00 – 11:00"; a day one is formatDayRange. Formatting only: the minutes
// are the Tenant's wall clock already, nothing is converted.
export interface RentalPeriodView {
  startDay: string
  endDay: string
  startMinute?: number | null
  endMinute?: number | null
  startTime?: string | null
  endTime?: string | null
}

function clockOf(minute: number | null | undefined, time: string | null | undefined): string | null {
  if (time) return formatClockTime(time)
  if (minute === null || minute === undefined) return null
  return `${Math.floor(minute / 60)}:${String(minute % 60).padStart(2, '0')}`
}

export function formatRentalPeriod(period: RentalPeriodView): string {
  const start = clockOf(period.startMinute, period.startTime)
  const end = clockOf(period.endMinute, period.endTime)
  if (start === null || end === null) return formatDayRange(period.startDay, period.endDay)
  return `${formatDay(period.startDay)}, ${start} – ${end}`
}

// D-67 (#289): how late an hourly return is — "25 min", "2 h 5 min".
export function formatLateMinutes(minutes: number): string {
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  if (hours === 0) return `${rest} min`
  return rest === 0 ? `${hours} h` : `${hours} h ${rest} min`
}

export function isIntraDayPeriod(period: RentalPeriodView): boolean {
  return (
    (period.startTime != null && period.endTime != null) ||
    (period.startMinute != null && period.endMinute != null)
  )
}

// A real instant (recorded_at, occurred_at, ...) — Europe/Bratislava,
// never raw ISO (D-51).
export function formatDateTime(isoTimestamp: string | Date): string {
  const instant = typeof isoTimestamp === 'string' ? new Date(isoTimestamp) : isoTimestamp
  return new Intl.DateTimeFormat(LOCALE, {
    day: 'numeric',
    month: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: TIME_ZONE,
  }).format(instant)
}

// The time of day of an instant, Europe/Bratislava ("14:35").
export function formatTime(isoTimestamp: string | Date): string {
  const instant = typeof isoTimestamp === 'string' ? new Date(isoTimestamp) : isoTimestamp
  return new Intl.DateTimeFormat(LOCALE, { hour: '2-digit', minute: '2-digit', timeZone: TIME_ZONE }).format(instant)
}

// D-75: a requested clock time "09:30" as Slovak writes it, "9:30". A wall
// time with no day and no zone: nothing is converted.
export function formatClockTime(time: string): string {
  return time.replace(/^0(\d)/, '$1')
}

// S-25 (D-63): a ratio such as utilisation, 0.425 → "42,5 %".
export function formatPercent(ratio: number): string {
  return new Intl.NumberFormat(LOCALE, {
    style: 'percent',
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(ratio)
}

// Slovak counts take three forms: 1 deň, 2–4 dni, 0 or 5+ dní. The words
// come from sk.ts; only the choice and the number are made here.
export function formatCount(count: number, forms: { one: string; few: string; many: string }): string {
  const form = count === 1 ? forms.one : count >= 2 && count <= 4 ? forms.few : forms.many
  return form.replace('{count}', String(count))
}

// UIF-01: the one narrow exception to "this module never computes" — a
// default value for the public catalog's date range has to come from
// somewhere, and `.toISOString()` (UTC) silently shows yesterday's
// inventory between 00:00 and ~02:00 Bratislava time. This reads the
// clock in the right zone; it still never adds/subtracts a day — that
// stays Availability & Reservation's job server-side. `en-CA`'s date
// format is exactly `YYYY-MM-DD`.
export function todayInBratislava(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE }).format(new Date())
}

// S-01, S-07 (D-59; #303): the weekly opening hours as rows, consecutive
// days with the same hours joined — "Po – Pi" "7:00 – 17:00". Takes the
// server's "HH:MM" per ISO weekday ('1' Monday … '7' Sunday) and the day
// labels from the caller's copy; computes no time.
export interface OpeningHoursRow {
  days: string
  hours: string | null // null = closed
}

export function formatOpeningHours(
  hours: Record<string, { open: string; close: string } | null>,
  weekdayShort: readonly string[],
): OpeningHoursRow[] {
  const keyOf = (day: { open: string; close: string } | null | undefined) =>
    day ? `${formatClockTime(day.open)} – ${formatClockTime(day.close)}` : null
  const rows: { from: number; to: number; hours: string | null }[] = []
  for (let index = 0; index < 7; index++) {
    const value = keyOf(hours[String(index + 1)])
    const last = rows[rows.length - 1]
    if (last && last.hours === value) last.to = index
    else rows.push({ from: index, to: index, hours: value })
  }
  return rows.map(({ from, to, hours: value }) => ({
    days: from === to ? weekdayShort[from]! : `${weekdayShort[from]} – ${weekdayShort[to]}`,
    hours: value,
  }))
}

// The same rows on one line for running text (the terms): "Po – Pi 7:00 –
// 17:00, So 8:00 – 12:00, Ne zatvorené".
export function formatOpeningHoursInline(rows: readonly OpeningHoursRow[], closed: string): string {
  return rows.map((row) => `${row.days} ${row.hours ?? closed}`).join(', ')
}
