// The data a Customer email needs from Catalog, resolved at the utility layer
// because Notification may not import Catalog (D-02, D-28; #189).
//
// A Customer must never read "AssetType 13". The Operator worklists fall back
// to that kind of placeholder on purpose (a row should not disappear); an
// email cannot, so a missing name becomes plain words instead.
import type { MonetaryAmount, TenantId } from '../contexts/_shared'
import { createMonetaryAmount } from '../contexts/_shared'
import type { CatalogRepository } from '../contexts/catalog'
import {
  currentPhoneConfirmation,
  effectiveDeliveryTime,
  type LogisticsDeliveryRepository,
} from '../contexts/logistics-delivery'
import { UNNAMED_ASSET_TYPE, type ConfirmationLine } from '../contexts/notification'

// D-66: a group's Delivery / Collection legs in the shape Notification
// takes — the municipality name resolved here, since Notification may not
// import Logistics & Delivery.
export async function deliveryLinesForEmail(
  logisticsRepo: LogisticsDeliveryRepository,
  tenantId: TenantId,
  reservationGroupId: number,
) {
  const [deliveries, zone] = await Promise.all([
    logisticsRepo.listDeliveriesForGroup(tenantId, reservationGroupId),
    logisticsRepo.listZone(tenantId),
  ])
  const names = new Map(zone.map((m) => [m.id, m.name]))
  // D-80 (#321): a time agreed on the phone call replaces the request in
  // every later e-mail (the reminders); the request itself stays stored.
  const confirmations = await Promise.all(
    deliveries.map(async (d) =>
      currentPhoneConfirmation(await logisticsRepo.listPhoneConfirmations(tenantId, d.id)),
    ),
  )
  return deliveries.map((d, i) => ({
    leg: d.leg,
    timeWindow: d.timeWindow,
    requestedTime: effectiveDeliveryTime(d.requestedTime, confirmations[i] ?? null),
    place:
      d.municipalityId !== null && names.has(d.municipalityId)
        ? `${d.address}, ${names.get(d.municipalityId)}`
        : d.address,
    fee: d.fee,
    outsideZone: d.outsideZone,
    distanceKm: d.distanceKm,
  }))
}

interface ReservedPeriod {
  assetTypeId: number
  // D-67 (#288): minutes set on an hourly Reservation.
  period: { startDay: string; endDay: string; startMinute?: number; endMinute?: number }
}

export async function assetTypeNameForEmail(
  catalogRepo: CatalogRepository,
  tenantId: TenantId,
  assetTypeId: number,
): Promise<string> {
  return (await catalogRepo.getAssetType(tenantId, assetTypeId))?.name ?? UNNAMED_ASSET_TYPE
}

// FR-06: every unit is its own Reservation, so three drills for the same days
// arrive as three. The email says "× 3". Order follows the first appearance.
// The deposit (D-07) is per unit and is only summed within one currency (D-21):
// when a deposit cannot be named, the email says only that it is paid in cash.
export async function buildConfirmationSummary(
  catalogRepo: CatalogRepository,
  tenantId: TenantId,
  reservations: ReservedPeriod[],
): Promise<{ lines: ConfirmationLine[]; depositTotal: MonetaryAmount | null }> {
  const grouped = new Map<
    string,
    {
      assetTypeId: number
      startDay: string
      endDay: string
      startMinute: number | null
      endMinute: number | null
      quantity: number
    }
  >()
  for (const { assetTypeId, period } of reservations) {
    const key = `${assetTypeId}|${period.startDay}|${period.endDay}|${period.startMinute ?? ''}|${period.endMinute ?? ''}`
    const existing = grouped.get(key)
    if (existing) existing.quantity += 1
    else {
      grouped.set(key, {
        assetTypeId,
        startDay: period.startDay,
        endDay: period.endDay,
        startMinute: period.startMinute ?? null,
        endMinute: period.endMinute ?? null,
        quantity: 1,
      })
    }
  }

  const assetTypes = new Map(
    await Promise.all(
      [...new Set(reservations.map((r) => r.assetTypeId))].map(
        async (id) => [id, await catalogRepo.getAssetType(tenantId, id)] as const,
      ),
    ),
  )

  const lines: ConfirmationLine[] = []
  let depositCents = 0
  let depositKnown = reservations.length > 0
  let currency: MonetaryAmount['currency'] | null = null

  for (const group of grouped.values()) {
    const assetType = assetTypes.get(group.assetTypeId) ?? null
    lines.push({
      assetTypeName: assetType?.name ?? UNNAMED_ASSET_TYPE,
      quantity: group.quantity,
      startDay: group.startDay,
      endDay: group.endDay,
      ...(group.startMinute !== null && group.endMinute !== null
        ? { startMinute: group.startMinute, endMinute: group.endMinute }
        : {}),
    })

    if (!assetType) {
      depositKnown = false
    } else if (currency !== null && currency !== assetType.depositAmount.currency) {
      depositKnown = false
    } else {
      currency = assetType.depositAmount.currency
      depositCents += assetType.depositAmount.amount * group.quantity
    }
  }

  return {
    lines,
    depositTotal: depositKnown && currency ? createMonetaryAmount(depositCents, currency) : null,
  }
}
