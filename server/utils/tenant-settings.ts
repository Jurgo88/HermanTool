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
import { DEFAULT_MONTHLY_CAP, assertValidRecommendationCap } from '../contexts/tool-recommendation'

export interface TenantSettings {
  onlinePaymentDiscountBasisPoints: number | null
  // D-66 (OQ #32): null until the Tenant sets them.
  deliveryFlatFee: MonetaryAmount | null
  deliveryPerKmRate: MonetaryAmount | null
  // D-74: where the road distance starts, and how far the Tenant delivers
  // (null = no limit).
  deliveryOriginAddress: string | null
  deliveryMaxDistanceKm: number | null
  // D-64: the monthly cap for AI recommendations. Null in the database
  // means the owner's default (10 €) applies; this field is the cap in force.
  recommendationMonthlyCap: MonetaryAmount
  recommendationCapIsDefault: boolean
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
      delivery_max_distance_km: number | null
      recommendation_monthly_cap_cents: number | null
      recommendation_cap_currency: MonetaryAmount['currency']
      updated_at: Date
    }[]
  >`
    select online_payment_discount_basis_points, delivery_flat_fee_cents, delivery_per_km_cents,
      delivery_fee_currency, delivery_origin_address, delivery_max_distance_km,
      recommendation_monthly_cap_cents, recommendation_cap_currency, updated_at
    from tenant_settings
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
    deliveryMaxDistanceKm: row?.delivery_max_distance_km ?? null,
    recommendationMonthlyCap:
      row?.recommendation_monthly_cap_cents === null || row?.recommendation_monthly_cap_cents === undefined
        ? DEFAULT_MONTHLY_CAP
        : createMonetaryAmount(row.recommendation_monthly_cap_cents, row.recommendation_cap_currency),
    recommendationCapIsDefault:
      row?.recommendation_monthly_cap_cents === null || row?.recommendation_monthly_cap_cents === undefined,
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

export function deliverySettingsOf(settings: TenantSettings) {
  return {
    flatFee: settings.deliveryFlatFee,
    perKmRate: settings.deliveryPerKmRate,
    originAddress: settings.deliveryOriginAddress,
    maxDistanceKm: settings.deliveryMaxDistanceKm,
  }
}
