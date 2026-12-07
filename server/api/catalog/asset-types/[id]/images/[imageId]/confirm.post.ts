import { confirmCatalogImageUpload, MAX_CATALOG_IMAGE_BYTES } from '../../../../../../contexts/catalog'
import {
  createCatalogImageDeps,
  getAssetTypeIdParam,
  getCatalogImageIdParam,
  translateCatalogError,
} from '../../../../../../utils/catalog-deps'
import { toCatalogImageView } from '../../../../../../utils/catalog-image-view'
import { requireOperator } from '../../../../../../utils/operator-session'

// D-78, D-40: step 2 of an upload. The image is listed only once the
// HEAD check finds its object within the size limit.
export default defineEventHandler(async (event) => {
  const operator = await requireOperator(event)
  const assetTypeId = getAssetTypeIdParam(event)
  const catalogImageId = getCatalogImageIdParam(event)
  const { imageRepo, imageGateway } = createCatalogImageDeps(event)

  let result
  try {
    result = await confirmCatalogImageUpload(imageRepo, imageGateway, {
      tenantId: operator.tenantId,
      assetTypeId,
      catalogImageId,
    })
  } catch (err) {
    translateCatalogError(err)
  }

  if (result.outcome === 'not_yet_uploaded') {
    throw createError({
      statusCode: 409,
      statusMessage: 'The image has not been uploaded yet.',
      data: { code: 'CatalogImageNotYetUploaded' },
    })
  }
  if (result.outcome === 'oversized') {
    throw createError({
      statusCode: 413,
      statusMessage: 'The image is larger than the limit.',
      data: { code: 'CatalogImageOversized', limit: MAX_CATALOG_IMAGE_BYTES, contentLength: result.contentLength },
    })
  }
  return toCatalogImageView(result.catalogImage)
})
