import { z } from 'zod'
import {
  getAvailableCountsForPeriod,
  rentalPeriodLengthInDays,
  validateRentalPeriod,
} from '../../../../contexts/availability-reservation'
import { createAvailabilityReservationDeps, translateAvailabilityReservationError } from '../../../../utils/availability-reservation-deps'
import { createCatalogDeps, getAssetTypeIdParam } from '../../../../utils/catalog-deps'
import { toRentalPeriod } from '../../../../utils/availability-reservation-validation'
import { getSeededTenantId } from '../../../../utils/tenant'

// D-67 (#288): an intra-day period also passes "HH:MM" start and end.
const querySchema = z.object({
  startDay: z.string(),
  endDay: z.string(),
  startTime: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  endTime: z.string().regex(/^\d{2}:\d{2}$/).optional(),
})

// FR-02, FR-03, D-08, W1, R-08 (issue #76/IR-08): a Visitor sees
// availability before committing — the public browse page's other
// missing half. No session, no cookie, no record written, same as
// ../asset-types.get.ts. Depends on D-38 (IR-01): this reads the
// rentable POOL via getAvailableCount, never the literal Rentable
// status count, so a HandoverOut elsewhere does not publish a wrong
// number here.
//
// Import-light deliberately (R-08): this is on the pre-commitment path,
// same discipline as the scan route.
const MAX_WINDOW_DAYS = 92 // ~3 months — a browse-page query, not a report

export default defineEventHandler(async (event) => {
  const assetTypeId = getAssetTypeIdParam(event)
  const query = await getValidatedQuery(event, querySchema.parse)

  const catalog = createCatalogDeps(event)
  const availability = createAvailabilityReservationDeps(event)

  try {
    const tenantId = await getSeededTenantId(catalog.sql)

    const assetType = await catalog.repo.getAssetType(tenantId, assetTypeId)
    // Same posture as a Reservation for an unpublished AssetType: a
    // Visitor has no business reason to see availability for something
    // not offered, published or not yet created reads identically.
    if (!assetType || !assetType.published) {
      throw createError({ statusCode: 404, statusMessage: 'AssetType not found.' })
    }

    const period = toRentalPeriod(query)
    validateRentalPeriod(period) // throws InvalidRentalPeriodError for a malformed/inverted range
    if (rentalPeriodLengthInDays(period) > MAX_WINDOW_DAYS) {
      throw createError({ statusCode: 400, statusMessage: `Range exceeds ${MAX_WINDOW_DAYS} days.` })
    }

    const perDay = await getAvailableCountsForPeriod(availability.repo, availability.repo.readRentablePoolCount, {
      tenantId,
      assetTypeId,
      period,
    })

    // D-87: an empty pool is "currently unavailable", not "taken".
    const poolEmpty = (await availability.repo.readRentablePoolCount(tenantId, assetTypeId)) === 0

    return { assetTypeId, poolEmpty, days: perDay }
  } catch (err) {
    translateAvailabilityReservationError(err)
  } finally {
    await Promise.all([catalog.close(), availability.close()])
  }
})
