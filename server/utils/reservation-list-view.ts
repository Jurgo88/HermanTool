// S-30 Rezervácie: the Operator's read-only list of Reservations,
// grouped by ReservationGroup. Composed at the root, like the S-29
// schedule (delivery-schedule.ts), because it joins Availability &
// Reservation (the commercial claim) to Handover & Possession (what
// physically happened), Customer Identity & Compliance (who) and Catalog
// (the AssetType's name) — none of which may import each other (D-02).
//
// Two clocks, kept apart (Part 1 §3): `state` is the commercial fact as
// stored, `possession` is derived from the RentalAgreement. Nothing here
// writes either, and there is no "fulfilled" — a Reservation stays
// Confirmed however its Asset is doing (FR-07).
//
// One exception to "as stored": a Pending Reservation whose hold has
// lapsed is shown as Expired before the expiry job has written it, so the
// list never claims days are held when they are not (D-18).
import type postgres from 'postgres'
import { z } from 'zod'
import type { TenantId } from '../contexts/_shared'
import type { PaymentMethod, ReservationState } from '../contexts/availability-reservation'
import { addRentalDays } from '../contexts/availability-reservation'

// Presentation, not policy: how far ahead "upcoming" looks, the widest
// custom range, and the most rows one response carries.
export const UPCOMING_DAYS_AHEAD = 30
export const MAX_RANGE_DAYS = 92
export const MAX_ROWS = 500

export const RESERVATION_STATES = ['pending', 'confirmed', 'cancelled', 'expired'] as const
export const DEFAULT_STATES: ReservationState[] = ['pending', 'confirmed']

export type ReservationListWindow = 'upcoming' | 'current' | 'custom'

// Derived from the RentalAgreement (Handover & Possession), never stored
// on the Reservation.
export type PossessionView = 'not_handed_out' | 'with_customer' | 'returned' | 'lost'

export interface ReservationListQuery {
  window: ReservationListWindow
  fromDay: string
  toDay: string
  states: ReservationState[]
  search: string | null
}

export interface ReservationListRow {
  reservationId: number
  reservationGroupId: number
  assetTypeName: string
  startDay: string
  endDay: string
  startMinute: number | null
  endMinute: number | null
  state: ReservationState
  pendingExpiresAt: Date
  paymentMethod: PaymentMethod
  hasDelivery: boolean
  customerId: number | null
  customerName: string | null
  customerPhone: string | null
  rentalAgreementId: number | null
  handoverOutAt: Date | null
  handoverInAt: Date | null
  declaredLostAt: Date | null
}

export interface ReservationListEntry {
  reservationId: number
  assetTypeName: string
  period: { startDay: string; endDay: string; startMinute?: number; endMinute?: number }
  state: ReservationState
  pendingExpiresAt: Date | null
  possession: PossessionView
  rentalAgreementId: number | null
  // Confirmed, starts today and not yet handed out: the counter's job.
  pickupToday: boolean
}

export interface ReservationListGroup {
  reservationGroupId: number
  paymentMethod: PaymentMethod
  hasDelivery: boolean
  customer: { id: number; name: string | null; phone: string | null } | null
  reservations: ReservationListEntry[]
}

export class InvalidReservationListQueryError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'InvalidReservationListQueryError'
  }
}

const dayPattern = /^\d{4}-\d{2}-\d{2}$/

const querySchema = z.object({
  window: z.enum(['upcoming', 'current', 'custom']).default('upcoming'),
  from: z.string().regex(dayPattern).optional(),
  to: z.string().regex(dayPattern).optional(),
  // Comma-separated, so the page can keep it in one query-string key.
  states: z.string().max(100).optional(),
  q: z.string().max(100).optional(),
})

// The HTTP boundary's query, resolved against the Tenant's `today` (D-51):
// a closed day range plus the states to show. Day arithmetic stays with
// Availability & Reservation (D-12) — ISO days compare as strings.
export function parseReservationListQuery(query: unknown, today: string): ReservationListQuery {
  const parsed = querySchema.safeParse(query)
  if (!parsed.success) throw new InvalidReservationListQueryError(parsed.error.message)
  const { window, from, to, states: rawStates, q } = parsed.data

  let fromDay: string
  let toDay: string
  if (window === 'upcoming') {
    fromDay = today
    toDay = addRentalDays(today, UPCOMING_DAYS_AHEAD)
  } else if (window === 'current') {
    fromDay = today
    toDay = today
  } else {
    if (!from || !to)
      throw new InvalidReservationListQueryError('A custom range needs from and to.')
    if (from > to) throw new InvalidReservationListQueryError('The range ends before it starts.')
    if (addRentalDays(from, MAX_RANGE_DAYS) < to) {
      throw new InvalidReservationListQueryError(`The range is longer than ${MAX_RANGE_DAYS} days.`)
    }
    fromDay = from
    toDay = to
  }

  let states = DEFAULT_STATES
  if (rawStates !== undefined && rawStates.trim() !== '') {
    const requested = rawStates.split(',').map((s) => s.trim())
    const unknown = requested.filter((s) => !(RESERVATION_STATES as readonly string[]).includes(s))
    if (unknown.length > 0) {
      throw new InvalidReservationListQueryError(`Unknown state: ${unknown.join(', ')}.`)
    }
    states = [...new Set(requested)] as ReservationState[]
  }

  const search = q?.trim() ? q.trim() : null
  return { window, fromDay, toDay, states, search }
}

export function derivePossession(
  row: Pick<ReservationListRow, 'rentalAgreementId' | 'handoverInAt' | 'declaredLostAt'>,
): PossessionView {
  if (row.rentalAgreementId === null) return 'not_handed_out'
  if (row.declaredLostAt !== null) return 'lost'
  if (row.handoverInAt !== null) return 'returned'
  return 'with_customer'
}

const startKey = (r: { startDay: string; startMinute: number | null }) =>
  `${r.startDay}T${String(r.startMinute ?? -1).padStart(4, '0')}`

// Groups rows by ReservationGroup (D-13): groups by their earliest start,
// Reservations inside a group by their own start, then AssetType name.
// A day Reservation sorts before an hourly one on the same day.
export function groupReservationRows(
  rows: ReservationListRow[],
  today: string,
): ReservationListGroup[] {
  const sorted = [...rows].sort(
    (a, b) =>
      startKey(a).localeCompare(startKey(b)) ||
      a.assetTypeName.localeCompare(b.assetTypeName, 'sk') ||
      a.reservationId - b.reservationId,
  )

  const groups = new Map<number, ReservationListGroup>()
  for (const row of sorted) {
    let group = groups.get(row.reservationGroupId)
    if (!group) {
      group = {
        reservationGroupId: row.reservationGroupId,
        paymentMethod: row.paymentMethod,
        hasDelivery: row.hasDelivery,
        customer:
          row.customerId === null
            ? null
            : { id: row.customerId, name: row.customerName, phone: row.customerPhone },
        reservations: [],
      }
      groups.set(row.reservationGroupId, group)
    }
    const possession = derivePossession(row)
    group.reservations.push({
      reservationId: row.reservationId,
      assetTypeName: row.assetTypeName,
      period: {
        startDay: row.startDay,
        endDay: row.endDay,
        ...(row.startMinute !== null && row.endMinute !== null
          ? { startMinute: row.startMinute, endMinute: row.endMinute }
          : {}),
      },
      state: row.state,
      pendingExpiresAt: row.state === 'pending' ? row.pendingExpiresAt : null,
      possession,
      rentalAgreementId: row.rentalAgreementId,
      pickupToday:
        row.state === 'confirmed' && possession === 'not_handed_out' && row.startDay === today,
    })
  }
  // Map keeps insertion order, and rows were inserted by earliest start.
  return [...groups.values()]
}

// `%` and `_` are wildcards to ilike; the Operator's text is not.
const escapeLike = (text: string) => text.replace(/[\\%_]/g, (c) => `\\${c}`)

export async function listReservationRows(
  sql: postgres.Sql,
  params: { tenantId: TenantId; query: ReservationListQuery; limit?: number },
): Promise<{ rows: ReservationListRow[]; truncated: boolean }> {
  const { tenantId, query } = params
  const limit = params.limit ?? MAX_ROWS
  // "Upcoming" means starting in the range; the other windows mean
  // overlapping it (a running Reservation is "current").
  const startsOnly = query.window === 'upcoming'
  const namePattern = query.search ? `%${escapeLike(query.search)}%` : null
  const digits = query.search ? query.search.replace(/\D/g, '') : ''
  const phonePattern = digits.length >= 3 ? `%${digits}%` : null

  const found = await sql<
    {
      id: number
      reservation_group_id: number
      asset_type_name: string
      start_day: string
      end_day: string
      start_minute: number | null
      end_minute: number | null
      state: ReservationState
      pending_expires_at: Date
      payment_method: PaymentMethod
      has_delivery: boolean
      customer_id: number | null
      customer_name: string | null
      customer_phone: string | null
      rental_agreement_id: number | null
      handover_out_at: Date | null
      handover_in_at: Date | null
      declared_lost_at: Date | null
    }[]
  >`
    with listed as (
      select r.*,
        case when r.state = 'pending' and r.pending_expires_at <= now()
          then 'expired' else r.state::text end as shown_state
      from reservations r
      where r.tenant_id = ${tenantId}
        and ${
          startsOnly
            ? sql`r.start_day between ${query.fromDay}::date and ${query.toDay}::date`
            : sql`r.start_day <= ${query.toDay}::date and r.end_day >= ${query.fromDay}::date`
        }
    )
    select r.id, r.reservation_group_id, t.name as asset_type_name,
      r.start_day::text as start_day, r.end_day::text as end_day,
      r.start_minute, r.end_minute, r.shown_state as state, r.pending_expires_at,
      g.payment_method,
      exists (
        select 1 from deliveries d
        where d.tenant_id = r.tenant_id and d.reservation_group_id = r.reservation_group_id
      ) as has_delivery,
      c.id as customer_id, nullif(c.name, '') as customer_name, nullif(c.phone, '') as customer_phone,
      ra.id as rental_agreement_id, ra.handover_out_at, ra.handover_in_at, ra.declared_lost_at
    from listed r
    join reservation_groups g on g.tenant_id = r.tenant_id and g.id = r.reservation_group_id
    join asset_types t on t.tenant_id = r.tenant_id and t.id = r.asset_type_id
    left join customers c on c.tenant_id = r.tenant_id and c.reservation_group_id = r.reservation_group_id
    left join rental_agreements ra on ra.tenant_id = r.tenant_id and ra.reservation_id = r.id
    where r.shown_state = any(${query.states}::text[])
      ${
        namePattern
          ? sql`and (
              c.name ilike ${namePattern}
              ${phonePattern ? sql`or regexp_replace(c.phone, '[^0-9]', '', 'g') like ${phonePattern}` : sql``}
            )`
          : sql``
      }
    order by r.start_day, r.start_minute nulls first, r.id
    limit ${limit + 1}
  `

  const rows = found.slice(0, limit).map((r): ReservationListRow => ({
    reservationId: r.id,
    reservationGroupId: r.reservation_group_id,
    assetTypeName: r.asset_type_name || `AssetType`,
    startDay: r.start_day,
    endDay: r.end_day,
    startMinute: r.start_minute,
    endMinute: r.end_minute,
    state: r.state,
    pendingExpiresAt: r.pending_expires_at,
    paymentMethod: r.payment_method,
    hasDelivery: r.has_delivery,
    customerId: r.customer_id,
    customerName: r.customer_name,
    customerPhone: r.customer_phone,
    rentalAgreementId: r.rental_agreement_id,
    handoverOutAt: r.handover_out_at,
    handoverInAt: r.handover_in_at,
    declaredLostAt: r.declared_lost_at,
  }))
  return { rows, truncated: found.length > limit }
}
