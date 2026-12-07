import { listAssetTypes } from '../../../contexts/catalog'
import { createCatalogDeps } from '../../../utils/catalog-deps'
import { catalogImageUrls, primaryCatalogImageUrl } from '../../../utils/catalog-image-view'
import { requireOperator } from '../../../utils/operator-session'

// FR-37 admin surface: an Operator sees every AssetType, published or
// not — unlike the public catalog browse (issue #11), which will only
// ever show published ones.
export default defineEventHandler(async (event) => {
  const operator = await requireOperator(event)
  const { repo, close } = createCatalogDeps(event)

  try {
    const assetTypes = await listAssetTypes(repo, { tenantId: operator.tenantId })
    // D-78: same-origin URLs for the admin list and pickers, primary first.
    return assetTypes.map((assetType) => ({
      ...assetType,
      imageUrl: primaryCatalogImageUrl(assetType.imageKeys),
      imageUrls: catalogImageUrls(assetType.imageKeys),
    }))
  } finally {
    await close()
  }
})
