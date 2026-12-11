// #318 (S-23, C-30): the admin quick search. Read-only and Tenant-scoped
// (FR-33): ReservationGroups by Customer name, e-mail, phone or group
// number; Assets by the code of their bound AssetTag; AssetTypes by name.
// It reads only what S-30, S-13 and S-19 already show. A Customer whose
// data was erased (D-69) has nothing left to match and is not searched.
// Queries are never stored or logged.
import type postgres from 'postgres'
import type { TenantId } from '../contexts/_shared'
import { addRentalDays } from '../contexts/availability-reservation'
import { MAX_RANGE_DAYS } from './reservation-list-view'

export const MIN_SEARCH_LENGTH = 2
export const MAX_SEARCH_LENGTH = 100
export const MAX_RESULTS_PER_GROUP = 5

export interface SearchQuery {
  // An ilike pattern for the text, wildcards escaped.
  pattern: string
  // A digits-only pattern for a phone number, when the text has 3+ digits.
  phonePattern: string | null
  // "123" or "#123": a ReservationGroup number.
  groupId: number | null
  // A prefix pattern for an AssetTag code.
  tagPrefix: string
}

// `%` and `_` are wildcards to ilike; the Operator's text is not.
const escapeLike = (text: string) => text.replace(/[\\%_]/g, (c) => `\\${c}`)

export function parseSearchQuery(raw: string): SearchQuery | null {
  const text = raw.trim()
  if (text.length < MIN_SEARCH_LENGTH || text.length > MAX_SEARCH_LENGTH) return null
  const digits = text.replace(/\D/g, '')
  const groupMatch = /^#?(\d{1,9})$/.exec(text)
  return {
    pattern: `%${escapeLike(text)}%`,
    phonePattern: digits.length >= 3 ? `%${digits}%` : null,
    groupId: groupMatch ? Number(groupMatch[1]) : null,
    tagPrefix: `${escapeLike(text)}%`,
  }
}

export interface ReservationGroupHit {
  reservationGroupId: number
  customerName: string
  customerPhone: string
  // The group's first and last RentalDay, and the window S-30 needs to
  // show it (a custom range is at most MAX_RANGE_DAYS long).
  firstDay: string
  lastDay: string
  listFrom: string
  listTo: string
  assetTypeNames: string[]
}

export interface AssetHit {
  assetId: number
  tagCode: string
  assetTypeName: string
  status: string
}

export interface AssetTypeHit {
  assetTypeId: number
  name: string
}

export interface AdminSearchResult {
  reservationGroups: ReservationGroupHit[]
  assets: AssetHit[]
  assetTypes: AssetTypeHit[]
}

export const EMPTY_SEARCH_RESULT: AdminSearchResult = {
  reservationGroups: [],
  assets: [],
  assetTypes: [],
}

// S-30 refuses a custom range longer than MAX_RANGE_DAYS; a longer group is
// listed from its first day, which still shows all of its Reservations
// starting in that range.
export function listWindowOf(firstDay: string, lastDay: string): { from: string; to: string } {
  const cap = addRentalDays(firstDay, MAX_RANGE_DAYS - 1)
  return { from: firstDay, to: lastDay < cap ? lastDay : cap }
}

export async function searchAdmin(
  sql: postgres.Sql,
  params: { tenantId: TenantId; query: SearchQuery },
): Promise<AdminSearchResult> {
  const { tenantId, query } = params

  const [groups, assets, assetTypes] = await Promise.all([
    sql<
      {
        reservation_group_id: number
        name: string
        phone: string
        first_day: string
        last_day: string
        asset_type_names: string[]
      }[]
    >`
      select c.reservation_group_id, c.name, c.phone,
        min(r.start_day)::text as first_day, max(r.end_day)::text as last_day,
        array_agg(distinct t.name) as asset_type_names
      from customers c
      join reservations r on r.tenant_id = c.tenant_id and r.reservation_group_id = c.reservation_group_id
      join asset_types t on t.tenant_id = r.tenant_id and t.id = r.asset_type_id
      where c.tenant_id = ${tenantId}
        and c.erased_at is null
        and (
          c.name ilike ${query.pattern}
          or c.email ilike ${query.pattern}
          ${query.phonePattern ? sql`or regexp_replace(c.phone, '[^0-9]', '', 'g') like ${query.phonePattern}` : sql``}
          ${query.groupId !== null ? sql`or c.reservation_group_id = ${query.groupId}` : sql``}
        )
      group by c.reservation_group_id, c.name, c.phone
      order by min(r.start_day) desc, c.reservation_group_id desc
      limit ${MAX_RESULTS_PER_GROUP}
    `,
    sql<{ asset_id: number; tag_code: string; asset_type_name: string; status: string }[]>`
      select a.id as asset_id, g.tag_code, t.name as asset_type_name, a.status::text as status
      from asset_tags g
      join assets a on a.tenant_id = g.tenant_id and a.id = g.asset_id
      join asset_types t on t.tenant_id = a.tenant_id and t.id = a.asset_type_id
      where g.tenant_id = ${tenantId}
        and g.unbound_at is null
        and g.tag_code ilike ${query.tagPrefix}
      order by g.tag_code
      limit ${MAX_RESULTS_PER_GROUP}
    `,
    sql<{ id: number; name: string }[]>`
      select t.id, t.name
      from asset_types t
      where t.tenant_id = ${tenantId}
        and t.name ilike ${query.pattern}
      order by t.name
      limit ${MAX_RESULTS_PER_GROUP}
    `,
  ])

  return {
    reservationGroups: groups.map((g) => {
      const window = listWindowOf(g.first_day, g.last_day)
      return {
        reservationGroupId: g.reservation_group_id,
        customerName: g.name,
        customerPhone: g.phone,
        firstDay: g.first_day,
        lastDay: g.last_day,
        listFrom: window.from,
        listTo: window.to,
        assetTypeNames: g.asset_type_names,
      }
    }),
    assets: assets.map((a) => ({
      assetId: a.asset_id,
      tagCode: a.tag_code,
      assetTypeName: a.asset_type_name,
      status: a.status,
    })),
    assetTypes: assetTypes.map((t) => ({ assetTypeId: t.id, name: t.name })),
  }
}
