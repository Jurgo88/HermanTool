import { reorderCatalogImages } from '../../../../../contexts/catalog'
import { createCatalogImageDeps, getAssetTypeIdParam, translateCatalogError } from '../../../../../utils/catalog-deps'
import { toCatalogImageView } from '../../../../../utils/catalog-image-view'
import { catalogImageReorderBodySchema } from '../../../../../utils/catalog-validation'
import { requireOperator } from '../../../../../utils/operator-session'

// D-78: the new order of every confirmed image; the first becomes primary.
export default defineEventHandler(async (event) => {
  const operator = await requireOperator(event)
  const assetTypeId = getAssetTypeIdParam(event)
  const { catalogImageIds } = await readValidatedBody(event, catalogImageReorderBodySchema.parse)
  const { imageRepo } = createCatalogImageDeps(event)

  try {
    const images = await reorderCatalogImages(imageRepo, {
      tenantId: operator.tenantId,
      assetTypeId,
      catalogImageIds: catalogImageIds.map((id) => id.toLowerCase()),
    })
    return images.map(toCatalogImageView)
  } catch (err) {
    translateCatalogError(err)
  }
})
