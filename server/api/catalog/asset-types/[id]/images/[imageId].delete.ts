import { removeCatalogImage } from '../../../../../contexts/catalog'
import {
  createCatalogImageDeps,
  getAssetTypeIdParam,
  getCatalogImageIdParam,
  translateCatalogError,
} from '../../../../../utils/catalog-deps'
import { toCatalogImageView } from '../../../../../utils/catalog-image-view'
import { requireOperator } from '../../../../../utils/operator-session'

// D-78: removes an image, row and object. Returns the remaining images,
// renumbered so position 0 is still the primary one.
export default defineEventHandler(async (event) => {
  const operator = await requireOperator(event)
  const assetTypeId = getAssetTypeIdParam(event)
  const catalogImageId = getCatalogImageIdParam(event)
  const { imageRepo, imageGateway } = createCatalogImageDeps(event)

  try {
    const remaining = await removeCatalogImage(imageRepo, imageGateway, {
      tenantId: operator.tenantId,
      assetTypeId,
      catalogImageId,
    })
    return remaining.map(toCatalogImageView)
  } catch (err) {
    translateCatalogError(err)
  }
})
