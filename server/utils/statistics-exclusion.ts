// D-94 (owner decision 16 Dec 2026): a ReservationGroup kept out of S-25
// Štatistiky — the owner's own trials on the production database. Nothing
// about the group changes; only reporting reads the exclusion. Append-only
// (statistics_exclusions): the latest row per group is in force. Every
// query is scoped by Tenant (FR-33); every row names its Operator (FR-34).
import type postgres from 'postgres'
import type { TenantId } from '../contexts/_shared'

export class ReservationGroupNotFoundError extends Error {
  constructor() {
    super('Reservation group not found.')
    this.name = 'ReservationGroupNotFoundError'
  }
}

// The groups currently kept out of reporting, as a subquery for `in (…)`.
export function excludedReservationGroupIds(sql: postgres.Sql, tenantId: TenantId) {
  return sql`
    select e.reservation_group_id from statistics_exclusions e
    where e.tenant_id = ${tenantId} and e.excluded
      and not exists (
        select 1 from statistics_exclusions l
        where l.tenant_id = e.tenant_id
          and l.reservation_group_id = e.reservation_group_id
          and l.id > e.id
      )
  `
}

export async function listExcludedReservationGroupIds(
  sql: postgres.Sql,
  tenantId: TenantId,
  groupIds: number[],
): Promise<Set<number>> {
  if (groupIds.length === 0) return new Set()
  const rows = await sql<{ reservation_group_id: number }[]>`
    select reservation_group_id from (${excludedReservationGroupIds(sql, tenantId)}) x
    where reservation_group_id in ${sql(groupIds)}
  `
  return new Set(rows.map((r) => r.reservation_group_id))
}

export async function countExcludedReservationGroups(
  sql: postgres.Sql,
  tenantId: TenantId,
): Promise<number> {
  const [row] = await sql<{ count: number }[]>`
    select count(*)::int as count from (${excludedReservationGroupIds(sql, tenantId)}) x
  `
  return row?.count ?? 0
}

export async function recordStatisticsExclusion(
  sql: postgres.Sql,
  params: {
    tenantId: TenantId
    reservationGroupId: number
    excluded: boolean
    note: string
    operatorId: string
  },
): Promise<{ reservationGroupId: number; excluded: boolean }> {
  const { tenantId, reservationGroupId, excluded, note, operatorId } = params
  const [group] = await sql<{ id: number }[]>`
    select id from reservation_groups where tenant_id = ${tenantId} and id = ${reservationGroupId}
  `
  if (!group) throw new ReservationGroupNotFoundError()
  await sql`
    insert into statistics_exclusions (tenant_id, reservation_group_id, excluded, note, operator_id)
    values (${tenantId}, ${reservationGroupId}, ${excluded}, ${note}, ${operatorId})
  `
  return { reservationGroupId, excluded }
}
