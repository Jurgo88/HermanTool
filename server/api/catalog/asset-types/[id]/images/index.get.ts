import { listCatalogImages } from '../../../../../contexts/catalog'
import { createCatalogImageDeps, getAssetTypeIdParam, translateCatalogError } from '../../../../../utils/catalog-deps'
import { toCatalogImageView } from '../../../../../utils/catalog-image-view'
import { requireOperator } from '../../../../../utils/operator-session'

// D-78, S-19: the confirmed images of an AssetType, primary first.
export default defineEventHandler(async (event) => {
  const operator = await requireOperator(event)
  const assetTypeId = getAssetTypeIdParam(event)
  const { imageRepo } = createCatalogImageDeps(event)

  try {
    const images = await listCatalogImages(imageRepo, { tenantId: operator.tenantId, assetTypeId })
    return images.map(toCatalogImageView)
  } catch (err) {
    translateCatalogError(err)
  }
})
