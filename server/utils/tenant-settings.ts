// Tenant policy values (D-65; later D-66), read and written at the
// composition root. Tenant & Access is [Future] in Part 1, so there is no
// context to own them yet: this is one row per Tenant, every read and write
// scoped by tenant_id (FR-33), every write attributed (FR-34).
//
// No value here is ever invented: a column the Tenant has not set is NULL
// and the feature that reads it treats NULL as "off" (OQ #31).
import type postgres from 'postgres'
import { createMonetaryAmount, type MonetaryAmount, type TenantId } from '../contexts/_shared'
import { assertValidOnlineDiscount } from '../contexts/payments'
import {
  InvalidOpeningHoursError,
  assertValidOpeningHours,
  type IntraDayPolicy,
  type OpeningHours,
} from '../contexts/availability-reservation'
import { normalisePublicContact } from './shop-info'
import { DEFAULT_MONTHLY_CAP, assertValidRecommendationCap } from '../contexts/tool-recommendation'

export interface TenantSettings {
  onlinePaymentDiscountBasisPoints: number | null
  // D-66 (OQ #32): null until the Tenant sets them.
  deliveryFlatFee: MonetaryAmount | null
  deliveryPerKmRate: MonetaryAmount | null
  // D-74: where the road distance starts, and how far the Tenant delivers
  // (null = no limit).
  deliveryOriginAddress: string | null
  // #276: the origin's coordinates (OpenStreetMap), null when unknown.
  deliveryOriginPosition: { lon: number; lat: number } | null
  deliveryMaxDistanceKm: number | null
  // D-64: the monthly cap for AI recommendations. Null in the database
  // means the owner's default (10 €) applies; this field is the cap in force.
  recommendationMonthlyCap: MonetaryAmount
  recommendationCapIsDefault: boolean
  // D-67, D-76 (#287): opening hours per ISO weekday, the buffer after an
  // hourly Reservation and the shortest one. Null = not set: no hourly
  // rental is offered until all three are.
  openingHours: OpeningHours | null
  hourlyBufferMinutes: number | null
  hourlyMinMinutes: number | null
  // D-59 (#301): the phone and e-mail shown on the public surface. Null =
  // not shown.
  publicPhone: string | null
  publicEmail: string | null
  updatedAt: Date | null
}

export async function getTenantSettings(
  sql: postgres.Sql,
  tenantId: TenantId,
): Promise<TenantSettings> {
  const rows = await sql<
    {
      online_payment_discount_basis_points: number | null
      delivery_flat_fee_cents: number | null
      delivery_per_km_cents: number | null
      delivery_fee_currency: MonetaryAmount['currency']
      delivery_origin_address: string | null
      delivery_origin_lon?: number | null
      delivery_origin_lat?: number | null
      delivery_max_distance_km: number | null
      recommendation_monthly_cap_cents: number | null
      recommendation_cap_currency: MonetaryAmount['currency']
      opening_hours?: OpeningHours | null
      hourly_buffer_minutes?: number | null
      hourly_min_minutes?: number | null
      public_phone?: string | null
      public_email?: string | null
      updated_at: Date
    }[]
  >`
    -- select *, not a column list: code reaching a database one expand step
    -- behind (a deploy preview before its migration, D-30) reads a column it
    -- adds as absent instead of failing. Every field below tolerates undefined.
    select * from tenant_settings
    where tenant_id = ${tenantId}
  `
  const row = rows[0]
  const money = (cents: number | null | undefined) =>
    cents === null || cents === undefined
      ? null
      : createMonetaryAmount(cents, row?.delivery_fee_currency ?? 'EUR')
  return {
    onlinePaymentDiscountBasisPoints: row?.online_payment_discount_basis_points ?? null,
    deliveryFlatFee: money(row?.delivery_flat_fee_cents),
    deliveryPerKmRate: money(row?.delivery_per_km_cents),
    deliveryOriginAddress: row?.delivery_origin_address ?? null,
    deliveryOriginPosition:
      row?.delivery_origin_lon == null || row?.delivery_origin_lat == null
        ? null
        : { lon: row.delivery_origin_lon, lat: row.delivery_origin_lat },
    deliveryMaxDistanceKm: row?.delivery_max_distance_km ?? null,
    recommendationMonthlyCap:
      row?.recommendation_monthly_cap_cents === null || row?.recommendation_monthly_cap_cents === undefined
        ? DEFAULT_MONTHLY_CAP
        : createMonetaryAmount(row.recommendation_monthly_cap_cents, row.recommendation_cap_currency),
    recommendationCapIsDefault:
      row?.recommendation_monthly_cap_cents === null || row?.recommendation_monthly_cap_cents === undefined,
    openingHours: row?.opening_hours ?? null,
    hourlyBufferMinutes: row?.hourly_buffer_minutes ?? null,
    hourlyMinMinutes: row?.hourly_min_minutes ?? null,
    publicPhone: row?.public_phone ?? null,
    publicEmail: row?.public_email ?? null,
    updatedAt: row?.updated_at ?? null,
  }
}

export async function setOnlinePaymentDiscount(
  sql: postgres.Sql,
  params: { tenantId: TenantId; basisPoints: number | null; operatorId: string },
): Promise<TenantSettings> {
  assertValidOnlineDiscount(params.basisPoints)
  await sql`
    insert into tenant_settings (tenant_id, online_payment_discount_basis_points, updated_by_operator_id, updated_at)
    values (${params.tenantId}, ${params.basisPoints}, ${params.operatorId}, now())
    on conflict (tenant_id) do update set
      online_payment_discount_basis_points = excluded.online_payment_discount_basis_points,
      updated_by_operator_id = excluded.updated_by_operator_id,
      updated_at = now()
  `
  return getTenantSettings(sql, params.tenantId)
}

// D-66, D-74: the optional flat fee and the per-km rate for the service,
// in minor units of EUR (D-21), the origin address and the maximum
// distance. Null clears a value.
export async function setDeliverySettings(
  sql: postgres.Sql,
  params: {
    tenantId: TenantId
    flatFeeCents: number | null
    perKmCents: number | null
    originAddress: string | null
    maxDistanceKm: number | null
    operatorId: string
  },
): Promise<TenantSettings> {
  for (const value of [params.flatFeeCents, params.perKmCents]) {
    if (value !== null && (!Number.isInteger(value) || value < 0)) {
      throw new Error('Delivery fees are whole, non-negative amounts in minor units.')
    }
  }
  const max = params.maxDistanceKm
  if (max !== null && (!Number.isInteger(max) || max < 1 || max > 1000)) {
    throw new Error('The maximum delivery distance is a whole number of km, 1–1000.')
  }
  const origin = params.originAddress?.trim() || null
  await sql`
    insert into tenant_settings
      (tenant_id, delivery_flat_fee_cents, delivery_per_km_cents, delivery_origin_address,
       delivery_max_distance_km, updated_by_operator_id, updated_at)
    values (${params.tenantId}, ${params.flatFeeCents}, ${params.perKmCents}, ${origin},
      ${max}, ${params.operatorId}, now())
    on conflict (tenant_id) do update set
      delivery_flat_fee_cents = excluded.delivery_flat_fee_cents,
      delivery_per_km_cents = excluded.delivery_per_km_cents,
      delivery_origin_address = excluded.delivery_origin_address,
      -- #276: coordinates belong to an address; a new address clears them.
      delivery_origin_lon = case when tenant_settings.delivery_origin_address is distinct from excluded.delivery_origin_address
        then null else tenant_settings.delivery_origin_lon end,
      delivery_origin_lat = case when tenant_settings.delivery_origin_address is distinct from excluded.delivery_origin_address
        then null else tenant_settings.delivery_origin_lat end,
      delivery_max_distance_km = excluded.delivery_max_distance_km,
      updated_by_operator_id = excluded.updated_by_operator_id,
      updated_at = now()
  `
  return getTenantSettings(sql, params.tenantId)
}

// D-64: the monthly cap for AI recommendations, in euro cents. Null returns
// to the owner's default (10 €); 0 switches the recommendation off.
export async function setRecommendationMonthlyCap(
  sql: postgres.Sql,
  params: { tenantId: TenantId; cents: number | null; operatorId: string },
): Promise<TenantSettings> {
  assertValidRecommendationCap(params.cents)
  await sql`
    insert into tenant_settings (tenant_id, recommendation_monthly_cap_cents, updated_by_operator_id, updated_at)
    values (${params.tenantId}, ${params.cents}, ${params.operatorId}, now())
    on conflict (tenant_id) do update set
      recommendation_monthly_cap_cents = excluded.recommendation_monthly_cap_cents,
      updated_by_operator_id = excluded.updated_by_operator_id,
      updated_at = now()
  `
  return getTenantSettings(sql, params.tenantId)
}

// D-59 (#301): the public phone and e-mail. Blank clears a value; both are
// validated by assertValidPublicContact (server/utils/shop-info.ts).
export async function setPublicContact(
  sql: postgres.Sql,
  params: { tenantId: TenantId; phone: string | null; email: string | null; operatorId: string },
): Promise<TenantSettings> {
  const { phone, email } = normalisePublicContact(params)
  await sql`
    insert into tenant_settings (tenant_id, public_phone, public_email, updated_by_operator_id, updated_at)
    values (${params.tenantId}, ${phone}, ${email}, ${params.operatorId}, now())
    on conflict (tenant_id) do update set
      public_phone = excluded.public_phone,
      public_email = excluded.public_email,
      updated_by_operator_id = excluded.updated_by_operator_id,
      updated_at = now()
  `
  return getTenantSettings(sql, params.tenantId)
}

export function deliverySettingsOf(settings: TenantSettings) {
  return {
    flatFee: settings.deliveryFlatFee,
    perKmRate: settings.deliveryPerKmRate,
    originAddress: settings.deliveryOriginAddress,
    originPosition: settings.deliveryOriginPosition,
    maxDistanceKm: settings.deliveryMaxDistanceKm,
  }
}

// D-67, D-76: the hourly-rental policy, or null when any part is unset —
// then no AssetType is offered by the hour.
export function intraDayPolicyOf(settings: TenantSettings): IntraDayPolicy | null {
  const { openingHours, hourlyBufferMinutes, hourlyMinMinutes } = settings
  if (!openingHours || hourlyBufferMinutes === null || hourlyMinMinutes === null) return null
  return { openingHours, bufferMinutes: hourlyBufferMinutes, minMinutes: hourlyMinMinutes }
}

export class InvalidHourlyRentalSettingsError extends Error {
  constructor(detail: string) {
    super(`Hourly-rental settings are invalid: ${detail}`)
    this.name = new.target.name
  }
}

// D-67, D-76 (#287): opening hours, the buffer and the minimum length, set
// from admin. Attributed (FR-34), scoped by Tenant (FR-33).
export async function setHourlyRentalSettings(
  sql: postgres.Sql,
  params: {
    tenantId: TenantId
    openingHours: OpeningHours
    bufferMinutes: number
    minMinutes: number
    operatorId: string
  },
): Promise<TenantSettings> {
  try {
    assertValidOpeningHours(params.openingHours)
  } catch (err) {
    if (err instanceof InvalidOpeningHoursError) throw new InvalidHourlyRentalSettingsError(err.message)
    throw err
  }
  const step = (m: number, min: number, max: number) => Number.isInteger(m) && m >= min && m <= max && m % 30 === 0
  if (!step(params.bufferMinutes, 0, 240)) throw new InvalidHourlyRentalSettingsError('buffer is 0–240 min in 30-min steps')
  if (!step(params.minMinutes, 30, 720)) throw new InvalidHourlyRentalSettingsError('minimum is 30–720 min in 30-min steps')
  await sql`
    insert into tenant_settings
      (tenant_id, opening_hours, hourly_buffer_minutes, hourly_min_minutes, updated_by_operator_id, updated_at)
    values (${params.tenantId}, ${sql.json(params.openingHours)}, ${params.bufferMinutes}, ${params.minMinutes},
      ${params.operatorId}, now())
    on conflict (tenant_id) do update set
      opening_hours = excluded.opening_hours,
      hourly_buffer_minutes = excluded.hourly_buffer_minutes,
      hourly_min_minutes = excluded.hourly_min_minutes,
      updated_by_operator_id = excluded.updated_by_operator_id,
      updated_at = now()
  `
  return getTenantSettings(sql, params.tenantId)
}
