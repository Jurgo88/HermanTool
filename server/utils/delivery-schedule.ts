// The Operator's list of upcoming Deliveries and Collections (D-66; #217),
// composed at the root because it joins Logistics & Delivery's legs to the
// group's RentalPeriod (Availability & Reservation) and the Customer's
// phone (Customer Identity & Compliance). Read-only; Tenant-scoped (FR-33).
//
// A Delivery happens on the group's first RentalDay, a Collection on its
// last (D-66, D-09 unchanged). A group's Reservations may carry different
// periods (D-13): first = earliest start, last = latest end, over its
// active Reservations.
import type postgres from 'postgres'
import type { MonetaryAmount, TenantId } from '../contexts/_shared'
import { effectiveDeliveryTime } from '../contexts/logistics-delivery'
import type {
  DeliveryFeePaymentMethod,
  DeliveryLeg,
  TimeWindow,
} from '../contexts/logistics-delivery'

export interface ScheduledLeg {
  deliveryId: number
  reservationGroupId: number
  leg: DeliveryLeg
  day: string
  timeWindow: TimeWindow
  // #285: false while the group waits for the Customer's confirmation (or
  // payment); it holds the days only until its pending window lapses.
  confirmed: boolean
  // D-75: null on legs recorded before D-75.
  requestedTime: string | null
  // D-80 (#321): the Operator's phone call, the latest in force. The time
  // the leg happens at is the one agreed on the call, else the requested one.
  phoneConfirmation: { agreedTime: string | null; confirmedAt: Date } | null
  effectiveTime: string | null
  outsideZone: boolean
  municipality: string | null
  address: string
  fee: MonetaryAmount | null
  distanceKm: number | null
  feeAttested: boolean
  // #237: the attestation in force (none superseding it), for S-29 to show
  // and correct. `corrected` = it supersedes an earlier one.
  feePayment: {
    id: number
    amount: MonetaryAmount
    method: DeliveryFeePaymentMethod
    attestedAt: Date
    corrected: boolean
  } | null
  customerName: string | null
  customerPhone: string | null
}

const formatDay = (date: Date) => date.toISOString().slice(0, 10)

export async function listScheduledLegs(
  sql: postgres.Sql,
  params: { tenantId: TenantId; fromDay: string; toDay: string },
): Promise<ScheduledLeg[]> {
  const rows = await sql<
    {
      id: number
      reservation_group_id: number
      leg: DeliveryLeg
      day: Date
      time_window: TimeWindow
      confirmed: boolean
      requested_time: string | null
      outside_zone: boolean
      municipality: string | null
      address: string
      fee_cents: number | null
      fee_currency: MonetaryAmount['currency']
      distance_km: number | null
      fee_attested: boolean
      payment_id: number | null
      payment_amount_cents: number | null
      payment_currency: MonetaryAmount['currency'] | null
      payment_method: DeliveryFeePaymentMethod | null
      payment_attested_at: Date | null
      payment_corrected: boolean | null
      phone_agreed_time: string | null
      phone_confirmed_at: Date | null
      customer_name: string | null
      customer_phone: string | null
    }[]
  >`
    with spans as (
      select r.reservation_group_id, min(r.start_day) as first_day, max(r.end_day) as last_day,
        bool_or(r.state = 'confirmed') as confirmed
      from reservations r
      where r.tenant_id = ${params.tenantId}
        and (r.state = 'confirmed' or (r.state = 'pending' and r.pending_expires_at > now()))
      group by r.reservation_group_id
    )
    select d.id, d.reservation_group_id, d.leg,
      case when d.leg = 'delivery' then s.first_day else s.last_day end as day,
      d.time_window, s.confirmed, d.requested_time, d.outside_zone, m.name as municipality, d.address,
      d.fee_cents, d.fee_currency, d.distance_km,
      exists (select 1 from delivery_fee_payments p where p.tenant_id = d.tenant_id and p.delivery_id = d.id) as fee_attested,
      cur.id as payment_id, cur.amount_cents as payment_amount_cents,
      cur.currency as payment_currency, cur.method as payment_method,
      cur.attested_at as payment_attested_at, cur.supersedes_id is not null as payment_corrected,
      c.name as customer_name, c.phone as customer_phone,
      ph.agreed_time as phone_agreed_time, ph.confirmed_at as phone_confirmed_at
    from deliveries d
    join spans s on s.reservation_group_id = d.reservation_group_id
    left join lateral (
      select p.* from delivery_fee_payments p
      where p.tenant_id = d.tenant_id and p.delivery_id = d.id
        and not exists (
          select 1 from delivery_fee_payments x
          where x.tenant_id = p.tenant_id and x.supersedes_id = p.id
        )
      order by p.id desc
      limit 1
    ) cur on true
    left join lateral (
      select pc.agreed_time, pc.confirmed_at from delivery_phone_confirmations pc
      where pc.tenant_id = d.tenant_id and pc.delivery_id = d.id
      order by pc.id desc
      limit 1
    ) ph on true
    left join delivery_zone_municipalities m on m.tenant_id = d.tenant_id and m.id = d.municipality_id
    left join customers c on c.tenant_id = d.tenant_id and c.reservation_group_id = d.reservation_group_id
    where d.tenant_id = ${params.tenantId}
      and (case when d.leg = 'delivery' then s.first_day else s.last_day end)
        between ${params.fromDay}::date and ${params.toDay}::date
    -- D-80: by the time the leg happens at; a leg recorded before D-75
    -- carries only its half-day, placed at that half-day's start.
    order by day,
      coalesce(
        ph.agreed_time,
        d.requested_time,
        case when d.time_window = 'morning' then '08:00' else '12:00' end
      ),
      d.id
  `
  return rows.map((r) => ({
    deliveryId: r.id,
    reservationGroupId: r.reservation_group_id,
    leg: r.leg,
    day: formatDay(r.day),
    timeWindow: r.time_window,
    confirmed: r.confirmed,
    requestedTime: r.requested_time,
    phoneConfirmation:
      r.phone_confirmed_at === null
        ? null
        : { agreedTime: r.phone_agreed_time, confirmedAt: r.phone_confirmed_at },
    effectiveTime: effectiveDeliveryTime(
      r.requested_time,
      r.phone_confirmed_at === null ? null : { agreedTime: r.phone_agreed_time },
    ),
    outsideZone: r.outside_zone,
    municipality: r.municipality,
    address: r.address,
    fee: r.fee_cents === null ? null : { amount: r.fee_cents, currency: r.fee_currency },
    distanceKm: r.distance_km,
    feeAttested: r.fee_attested,
    feePayment:
      r.payment_id === null
        ? null
        : {
            id: r.payment_id,
            amount: { amount: r.payment_amount_cents!, currency: r.payment_currency! },
            method: r.payment_method!,
            attestedAt: r.payment_attested_at!,
            corrected: r.payment_corrected === true,
          },
    customerName: r.customer_name,
    customerPhone: r.customer_phone,
  }))
}
