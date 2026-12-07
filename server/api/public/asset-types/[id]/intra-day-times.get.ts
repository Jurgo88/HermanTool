import { z } from 'zod'
import {
  formatClockMinute,
  getBookableIntraDayTimes,
  openingHoursOn,
  tenantMinuteOfDay,
  todayRentalDay,
} from '../../../../contexts/availability-reservation'
import {
  createAvailabilityReservationDeps,
  translateAvailabilityReservationError,
} from '../../../../utils/availability-reservation-deps'
import { createCatalogDeps, getAssetTypeIdParam } from '../../../../utils/catalog-deps'
import { getTenantSettings, intraDayPolicyOf } from '../../../../utils/tenant-settings'
import { getSeededTenantId } from '../../../../utils/tenant'

const querySchema = z.object({ day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) })

// S-02 hourly picker (D-67, D-76; #287): the start times a Visitor can
// pick on `day`, each with its possible end times, as "HH:MM" — the page
// computes no time (D-51). Public and read-only like ./availability.get.ts:
// nothing is held; the checkout's slot holds decide (D-33).
//
// `offered` is false when the AssetType has no hourly rate or the Tenant
// has not set opening hours; then `starts` is empty.
export default defineEventHandler(async (event) => {
  const assetTypeId = getAssetTypeIdParam(event)
  const { day } = await getValidatedQuery(event, querySchema.parse)
  const catalog = createCatalogDeps(event)
  const availability = createAvailabilityReservationDeps(event)

  try {
    const tenantId = await getSeededTenantId(catalog.sql)
    const assetType = await catalog.repo.getAssetType(tenantId, assetTypeId)
    if (!assetType || !assetType.published) {
      throw createError({ statusCode: 404, statusMessage: 'AssetType not found.' })
    }
    const policy = intraDayPolicyOf(await getTenantSettings(catalog.sql, tenantId))
    if (!policy || !assetType.hourlyRate) {
      return {
        assetTypeId,
        day,
        offered: false,
        hourlyRate: null,
        openingHours: null,
        minMinutes: null,
        starts: [],
      }
    }

    const now = new Date()
    const starts = await getBookableIntraDayTimes(
      availability.repo,
      availability.repo.readRentablePoolCount,
      {
        tenantId,
        assetTypeId,
        day,
        policy,
        clock: { today: todayRentalDay(now), nowMinute: tenantMinuteOfDay(now) },
      },
    )
    const hours = openingHoursOn(policy.openingHours, day)
    return {
      assetTypeId,
      day,
      offered: true,
      hourlyRate: assetType.hourlyRate,
      openingHours: hours
        ? { open: formatClockMinute(hours.open), close: formatClockMinute(hours.close) }
        : null,
      minMinutes: policy.minMinutes,
      starts,
    }
  } catch (err) {
    translateAvailabilityReservationError(err)
  } finally {
    await Promise.all([catalog.close(), availability.close()])
  }
})
