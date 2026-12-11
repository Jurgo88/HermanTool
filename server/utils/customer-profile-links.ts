// D-82: which ReservationGroups belong to a CustomerProfile. Composes
// Availability & Reservation's groups with Customer Identity &
// Compliance's per-group Customer at the root (D-02), Tenant-scoped (FR-33).
import type postgres from 'postgres'
import type { TenantId } from '../contexts/_shared'

// A checkout while signed in.
export async function linkGroupToProfile(
  sql: postgres.Sql,
  params: { tenantId: TenantId; reservationGroupId: number; profileId: number },
): Promise<void> {
  await sql`
    update reservation_groups set customer_profile_id = ${params.profileId}
    where tenant_id = ${params.tenantId} and id = ${params.reservationGroupId}
  `
}

// The first sign-in (owner): earlier guest groups whose Customer gave the
// same, now verified, e-mail and is not erased (D-69) join the profile.
export async function linkGuestGroupsByEmail(
  sql: postgres.Sql,
  params: { tenantId: TenantId; profileId: number; emailNormalised: string },
): Promise<number> {
  const rows = await sql`
    update reservation_groups g set customer_profile_id = ${params.profileId}
    from customers c
    where g.tenant_id = ${params.tenantId}
      and c.tenant_id = g.tenant_id
      and c.reservation_group_id = g.id
      and g.customer_profile_id is null
      and c.erased_at is null
      and lower(btrim(c.email)) = ${params.emailNormalised}
    returning g.id
  `
  return rows.length
}

export interface ProfileReservationGroup {
  reservationGroupId: number
  createdAt: Date
  paymentMethod: string
  lines: {
    reservationId: number
    assetTypeName: string
    startDay: string
    endDay: string
    startMinute: number | null
    endMinute: number | null
    state: string
    pendingExpiresAt: Date | null
    handedOut: boolean
    returned: boolean
  }[]
}

// "Moje rezervácie": the linked groups whose Customer still exists (D-69),
// newest first. The physical side is derived, never written back (FR-28).
export async function listProfileReservationGroups(
  sql: postgres.Sql,
  params: { tenantId: TenantId; profileId: number },
): Promise<ProfileReservationGroup[]> {
  const rows = await sql<
    {
      reservation_group_id: number
      created_at: Date
      payment_method: string
      reservation_id: number
      asset_type_name: string
      start_day: string
      end_day: string
      start_minute: number | null
      end_minute: number | null
      state: string
      pending_expires_at: Date | null
      handed_out: boolean
      returned: boolean
    }[]
  >`
    select g.id as reservation_group_id, g.created_at, g.payment_method::text as payment_method,
      r.id as reservation_id, t.name as asset_type_name,
      r.start_day::text as start_day, r.end_day::text as end_day,
      r.start_minute, r.end_minute,
      -- D-18: a lapsed Pending is shown as Expired before the job writes it.
      case when r.state = 'pending' and r.pending_expires_at < now() then 'expired'
        else r.state::text end as state,
      r.pending_expires_at,
      (ra.id is not null) as handed_out, (ra.handover_in_at is not null) as returned
    from reservation_groups g
    join customers c on c.tenant_id = g.tenant_id and c.reservation_group_id = g.id
    join reservations r on r.tenant_id = g.tenant_id and r.reservation_group_id = g.id
    join asset_types t on t.tenant_id = r.tenant_id and t.id = r.asset_type_id
    left join rental_agreements ra on ra.tenant_id = r.tenant_id and ra.reservation_id = r.id
    where g.tenant_id = ${params.tenantId}
      and g.customer_profile_id = ${params.profileId}
      and c.erased_at is null
    order by g.created_at desc, g.id desc, r.start_day, r.id
  `
  const groups = new Map<number, ProfileReservationGroup>()
  for (const row of rows) {
    const group = groups.get(row.reservation_group_id) ?? {
      reservationGroupId: row.reservation_group_id,
      createdAt: row.created_at,
      paymentMethod: row.payment_method,
      lines: [],
    }
    group.lines.push({
      reservationId: row.reservation_id,
      assetTypeName: row.asset_type_name,
      startDay: row.start_day,
      endDay: row.end_day,
      startMinute: row.start_minute,
      endMinute: row.end_minute,
      state: row.state,
      pendingExpiresAt: row.pending_expires_at,
      handedOut: row.handed_out,
      returned: row.returned,
    })
    groups.set(row.reservation_group_id, group)
  }
  return [...groups.values()]
}
