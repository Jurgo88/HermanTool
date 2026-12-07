// CatalogImage (D-78, supersedes D-56): the Operator uploads photographs
// of an AssetType. The browser fits each one into an 800×800 WebP and
// PUTs it to a presigned URL; the server confirms it with one HEAD check
// (D-40) before it is ever listed or served.
import type { TenantId } from '../_shared'
import type { CatalogImageRepository } from './catalog-image-repository'
import { CATALOG_IMAGE_UPLOAD_URL_TTL_SECONDS, type CatalogImageStorageGateway } from './r2-gateway'
import {
  AssetTypeNotFoundError,
  CatalogImageLimitReachedError,
  CatalogImageNotFoundError,
  CatalogImageSequenceMismatchError,
  type CatalogImage,
} from './types'

// Placeholders, named and documented in D-78; the owner may change them.
export const MAX_CATALOG_IMAGES_PER_ASSET_TYPE = 8
export const MAX_CATALOG_IMAGE_BYTES = 1024 * 1024
// WebP is what the browser is asked for; JPEG is accepted because Safari's
// canvas cannot encode WebP. The extension follows the type.
export const CATALOG_IMAGE_CONTENT_TYPES = {
  'image/webp': 'webp',
  'image/jpeg': 'jpg',
} as const
export type CatalogImageContentType = keyof typeof CATALOG_IMAGE_CONTENT_TYPES

// D-78: keys are never reused, so the serving route may cache forever.
export function catalogImageObjectKey(
  tenantId: TenantId,
  assetTypeId: number,
  catalogImageId: string,
  contentType: CatalogImageContentType = 'image/webp',
): string {
  return `${tenantId}/${assetTypeId}/${catalogImageId}.${CATALOG_IMAGE_CONTENT_TYPES[contentType]}`
}

// The same-origin path the browser loads (D-53).
export function catalogImageUrl(objectKey: string): string {
  return `/catalog-img/${objectKey}`
}

export async function listCatalogImages(
  repo: CatalogImageRepository,
  params: { tenantId: TenantId; assetTypeId: number },
): Promise<CatalogImage[]> {
  return repo.listConfirmed(params.tenantId, params.assetTypeId)
}

export async function requestCatalogImageUpload(
  repo: CatalogImageRepository,
  gateway: CatalogImageStorageGateway,
  params: {
    tenantId: TenantId
    assetTypeId: number
    operatorId: string
    catalogImageId: string
    contentType: CatalogImageContentType
  },
): Promise<{ catalogImage: CatalogImage; uploadUrl: string; expiresAt: Date; contentType: string }> {
  const { tenantId, assetTypeId, operatorId, catalogImageId, contentType } = params

  const catalogImage = await repo.transaction(async (trx) => {
    if (!(await trx.lockAssetType(tenantId, assetTypeId))) throw new AssetTypeNotFoundError(assetTypeId)
    // Checked here so the Operator hears it before uploading, and again
    // at confirmation, where it is decided.
    const confirmed = await trx.listConfirmed(tenantId, assetTypeId)
    if (confirmed.length >= MAX_CATALOG_IMAGES_PER_ASSET_TYPE) {
      throw new CatalogImageLimitReachedError(MAX_CATALOG_IMAGES_PER_ASSET_TYPE)
    }
    return trx.insertPending(tenantId, {
      id: catalogImageId,
      assetTypeId,
      objectKey: catalogImageObjectKey(tenantId, assetTypeId, catalogImageId, contentType),
      operatorId,
    })
  })

  const { uploadUrl, expiresAt } = await gateway.generateUploadUrl(catalogImage.objectKey, contentType)
  return { catalogImage, uploadUrl, expiresAt, contentType }
}

export type ConfirmCatalogImageUploadOutcome =
  | { outcome: 'confirmed'; catalogImage: CatalogImage }
  | { outcome: 'not_yet_uploaded' }
  | { outcome: 'oversized'; contentLength: number }

export async function confirmCatalogImageUpload(
  repo: CatalogImageRepository,
  gateway: CatalogImageStorageGateway,
  params: { tenantId: TenantId; assetTypeId: number; catalogImageId: string; now?: Date },
): Promise<ConfirmCatalogImageUploadOutcome> {
  const { tenantId, assetTypeId, catalogImageId, now = new Date() } = params

  const image = await repo.getCatalogImage(tenantId, catalogImageId)
  if (!image || image.assetTypeId !== assetTypeId) throw new CatalogImageNotFoundError(catalogImageId)
  // Idempotent: a retried confirm, or the sweep reaching an image the
  // browser already confirmed, is success.
  if (image.status === 'confirmed') return { outcome: 'confirmed', catalogImage: image }

  const stat = await gateway.statObject(image.objectKey)
  if (!stat.exists) return { outcome: 'not_yet_uploaded' }

  const contentLength = stat.contentLength ?? 0
  if (contentLength > MAX_CATALOG_IMAGE_BYTES) {
    // Not evidence (unlike D-40's ConditionReports): an oversized upload
    // is simply discarded, row and object.
    await repo.deleteCatalogImage(tenantId, catalogImageId)
    await gateway.deleteObject(image.objectKey)
    return { outcome: 'oversized', contentLength }
  }

  try {
    const catalogImage = await repo.transaction(async (trx) => {
      if (!(await trx.lockAssetType(tenantId, assetTypeId))) throw new AssetTypeNotFoundError(assetTypeId)
      const current = await trx.getCatalogImage(tenantId, catalogImageId)
      if (!current) throw new CatalogImageNotFoundError(catalogImageId)
      if (current.status === 'confirmed') return current
      const confirmed = await trx.listConfirmed(tenantId, assetTypeId)
      if (confirmed.length >= MAX_CATALOG_IMAGES_PER_ASSET_TYPE) {
        throw new CatalogImageLimitReachedError(MAX_CATALOG_IMAGES_PER_ASSET_TYPE)
      }
      return trx.confirm(tenantId, catalogImageId, { position: confirmed.length, byteSize: contentLength, now })
    })
    return { outcome: 'confirmed', catalogImage }
  } catch (err) {
    if (err instanceof CatalogImageLimitReachedError) {
      await repo.deleteCatalogImage(tenantId, catalogImageId)
      await gateway.deleteObject(image.objectKey)
    }
    throw err
  }
}

// Removes the row first, then the object: a left-over object is invisible
// and harmless, a row without its object would be a broken image.
export async function removeCatalogImage(
  repo: CatalogImageRepository,
  gateway: CatalogImageStorageGateway,
  params: { tenantId: TenantId; assetTypeId: number; catalogImageId: string },
): Promise<CatalogImage[]> {
  const { tenantId, assetTypeId, catalogImageId } = params

  const { removed, remaining } = await repo.transaction(async (trx) => {
    if (!(await trx.lockAssetType(tenantId, assetTypeId))) throw new AssetTypeNotFoundError(assetTypeId)
    const image = await trx.getCatalogImage(tenantId, catalogImageId)
    if (!image || image.assetTypeId !== assetTypeId) throw new CatalogImageNotFoundError(catalogImageId)
    await trx.deleteCatalogImage(tenantId, catalogImageId)
    // Close the gap so position 0 is always the primary image.
    const rest = (await trx.listConfirmed(tenantId, assetTypeId)).map((i) => i.id)
    await trx.setPositions(tenantId, assetTypeId, rest)
    return { removed: image, remaining: await trx.listConfirmed(tenantId, assetTypeId) }
  })

  await gateway.deleteObject(removed.objectKey)
  return remaining
}

export async function reorderCatalogImages(
  repo: CatalogImageRepository,
  params: { tenantId: TenantId; assetTypeId: number; catalogImageIds: string[] },
): Promise<CatalogImage[]> {
  const { tenantId, assetTypeId, catalogImageIds } = params

  return repo.transaction(async (trx) => {
    if (!(await trx.lockAssetType(tenantId, assetTypeId))) throw new AssetTypeNotFoundError(assetTypeId)
    const current = await trx.listConfirmed(tenantId, assetTypeId)
    const currentIds = new Set(current.map((i) => i.id))
    const requested = new Set(catalogImageIds)
    if (
      requested.size !== catalogImageIds.length ||
      requested.size !== currentIds.size ||
      catalogImageIds.some((id) => !currentIds.has(id))
    ) {
      throw new CatalogImageSequenceMismatchError()
    }
    await trx.setPositions(tenantId, assetTypeId, catalogImageIds)
    return trx.listConfirmed(tenantId, assetTypeId)
  })
}

// A pending image whose upload URL has expired gets one last
// confirmation attempt; if the object is still not there, the row is
// removed. Not evidence, so nothing is kept (contrast D-40's reports).
export async function sweepPendingCatalogImages(
  repo: CatalogImageRepository,
  gateway: CatalogImageStorageGateway,
  params: { tenantId: TenantId; now?: Date },
): Promise<{ confirmedCount: number; removedCount: number }> {
  const { tenantId, now = new Date() } = params
  const cutoff = new Date(now.getTime() - CATALOG_IMAGE_UPLOAD_URL_TTL_SECONDS * 1000)
  let confirmedCount = 0
  let removedCount = 0

  for (const pending of await repo.listPendingOlderThan(tenantId, cutoff)) {
    try {
      const result = await confirmCatalogImageUpload(repo, gateway, {
        tenantId,
        assetTypeId: pending.assetTypeId,
        catalogImageId: pending.id,
        now,
      })
      if (result.outcome === 'confirmed') {
        confirmedCount++
        continue
      }
      if (result.outcome === 'oversized') {
        removedCount++
        continue
      }
    } catch (err) {
      if (!(err instanceof CatalogImageLimitReachedError)) throw err
      removedCount++
      continue
    }
    await repo.deleteCatalogImage(tenantId, pending.id)
    removedCount++
  }

  return { confirmedCount, removedCount }
}
