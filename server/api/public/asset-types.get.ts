import { listBrowsableAssetTypes } from '../../contexts/catalog'
import { createAvailabilityReservationDeps } from '../../utils/availability-reservation-deps'
import { createCatalogDeps } from '../../utils/catalog-deps'
import { primaryCatalogImageUrl } from '../../utils/catalog-image-view'
import { getSeededTenantId } from '../../utils/tenant'

// FR-02, W1, P2 §7: a Visitor browses published AssetTypes without
// identifying themselves and without leaving a record — no
// requireOperator() gate, no cookie, no session concept, nothing
// written. D-01: there is no Tenant header or session to resolve from
// on a public route, so this uses the single seeded Tenant.
export default defineEventHandler(async (event) => {
  const { repo, sql, close } = createCatalogDeps(event)
  const availability = createAvailabilityReservationDeps(event)

  try {
    const tenantId = await getSeededTenantId(sql)
    const [assetTypes, withPool] = await Promise.all([
      listBrowsableAssetTypes(repo, { tenantId }),
      // D-87: one read for the whole list, not one per AssetType.
      availability.repo.readAssetTypeIdsWithPool(tenantId),
    ])

    // D-87: an AssetType with no unit at all is listed as "currently
    // unavailable", after every one that can be rented. A stable sort, so
    // the catalog's own order holds within each half.
    const ordered = [...assetTypes].sort(
      (a, b) => Number(!withPool.has(a.id)) - Number(!withPool.has(b.id)),
    )

    // Only the fields a Visitor needs to decide whether to book —
    // never internal attribution (createdByOperatorId etc.), which has
    // no meaning outside the admin surface.
    return ordered.map((assetType) => ({
      id: assetType.id,
      name: assetType.name,
      description: assetType.description,
      dayRate: assetType.dayRate,
      depositAmount: assetType.depositAmount,
      powerSourceId: assetType.powerSourceId,
      useAreaIds: assetType.useAreaIds,
      imageUrl: primaryCatalogImageUrl(assetType.imageKeys),
      // D-55 (#304): the operating caution, shown on the browse card too.
      handlingNotice: assetType.handlingNotice,
      // D-87: whether any unit exists — never how many (D-38).
      poolEmpty: !withPool.has(assetType.id),
    }))
  } finally {
    await Promise.all([close(), availability.close()])
  }
})
