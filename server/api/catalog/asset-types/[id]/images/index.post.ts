import { randomUUID } from 'node:crypto'
import { requestCatalogImageUpload } from '../../../../../contexts/catalog'
import { createCatalogImageDeps, getAssetTypeIdParam, translateCatalogError } from '../../../../../utils/catalog-deps'
import { catalogImageUploadBodySchema } from '../../../../../utils/catalog-validation'
import { requireOperator } from '../../../../../utils/operator-session'

// D-78: step 1 of an upload. Creates a pending CatalogImage and returns a
// presigned PUT for its object; the browser uploads the WebP straight to
// R2 and then calls .../[imageId]/confirm. Attributed (FR-34).
export default defineEventHandler(async (event) => {
  const operator = await requireOperator(event)
  const assetTypeId = getAssetTypeIdParam(event)
  const body = await readValidatedBody(event, catalogImageUploadBodySchema.parse)
  const { imageRepo, imageGateway } = createCatalogImageDeps(event)

  try {
    const { catalogImage, uploadUrl, expiresAt, contentType } = await requestCatalogImageUpload(
      imageRepo,
      imageGateway,
      {
        tenantId: operator.tenantId,
        assetTypeId,
        operatorId: operator.id,
        catalogImageId: randomUUID(),
        contentType: body.contentType,
      },
    )
    return { catalogImageId: catalogImage.id, uploadUrl, expiresAt, contentType }
  } catch (err) {
    translateCatalogError(err)
  }
})
