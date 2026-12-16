import {
  getPublishedAssetType,
  listPublishedAccessoriesOf,
  listPublishedCompatibleOf,
} from '../../../contexts/catalog'
import {
  createCatalogDeps,
  getAssetTypeIdParam,
  translateCatalogError,
} from '../../../utils/catalog-deps'
import { applyOnlinePaymentDiscount } from '../../../contexts/payments'
import { createAvailabilityReservationDeps } from '../../../utils/availability-reservation-deps'
import { getSeededTenantId } from '../../../utils/tenant'
import { getTenantSettings } from '../../../utils/tenant-settings'
import { isOnlinePaymentEnabled } from '../../../utils/online-payment'
import { catalogImageUrls, primaryCatalogImageUrl } from '../../../utils/catalog-image-view'

// S-02 (D-58), FR-02: one published AssetType with its D-55 content and
// its D-57 Accessories and D-62 CompatibleAssetTypes, for a Visitor — no session, nothing written, same
// as ../asset-types.get.ts. Unpublished or an Accessory answers 404,
// exactly like a missing id.
export default defineEventHandler(async (event) => {
  const assetTypeId = getAssetTypeIdParam(event)
  const { repo, sql, close } = createCatalogDeps(event)
  const availability = createAvailabilityReservationDeps(event)

  try {
    const tenantId = await getSeededTenantId(sql)
    const assetType = await getPublishedAssetType(repo, { tenantId, assetTypeId })
    const [accessories, compatible, settings, pool] = await Promise.all([
      listPublishedAccessoriesOf(repo, { tenantId, principalId: assetTypeId }),
      listPublishedCompatibleOf(repo, { tenantId, assetTypeId }),
      getTenantSettings(sql, tenantId),
      availability.repo.readRentablePoolCount(tenantId, assetTypeId),
    ])
    // D-65: "25 €/deň · pri platbe online 22,50 €" — computed here, never
    // in the browser. Null when the Tenant has set no discount (OQ #31).
    // D-73: no online price while online payment is switched off.
    const discount = isOnlinePaymentEnabled(event) ? settings.onlinePaymentDiscountBasisPoints : null
    const onlineDayRate =
      discount === null ? null : applyOnlinePaymentDiscount(assetType.dayRate, discount).rentalFee

    return {
      id: assetType.id,
      name: assetType.name,
      description: assetType.description,
      dayRate: assetType.dayRate,
      onlineDayRate,
      depositAmount: assetType.depositAmount,
      // D-67 (#288): null = day rental only.
      hourlyRate: assetType.hourlyRate,
      // D-87: no unit at all — S-02 says "currently unavailable" instead of
      // a month of "taken" days. Whether, never how many (D-38).
      poolEmpty: pool === 0,
      powerSourceId: assetType.powerSourceId,
      useAreaIds: assetType.useAreaIds,
      specifications: assetType.specifications,
      includedContents: assetType.includedContents,
      handlingNotice: assetType.handlingNotice,
      // D-78: same-origin URLs, primary first.
      imageUrl: primaryCatalogImageUrl(assetType.imageKeys),
      imageUrls: catalogImageUrls(assetType.imageKeys),
      accessories: accessories.map((accessory) => ({
        id: accessory.id,
        name: accessory.name,
        dayRate: accessory.dayRate,
        depositAmount: accessory.depositAmount,
        hourlyRate: accessory.hourlyRate,
        imageUrl: primaryCatalogImageUrl(accessory.imageKeys),
      })),
      compatible: compatible.map((other) => ({
        id: other.id,
        name: other.name,
        dayRate: other.dayRate,
        depositAmount: other.depositAmount,
        imageUrl: primaryCatalogImageUrl(other.imageKeys),
      })),
    }
  } catch (err) {
    translateCatalogError(err)
  } finally {
    await Promise.all([close(), availability.close()])
  }
})
