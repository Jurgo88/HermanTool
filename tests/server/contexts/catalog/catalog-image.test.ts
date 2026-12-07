import { beforeEach, describe, expect, it } from 'vitest'
import type { TenantId } from '../../../../server/contexts/_shared'
import {
  MAX_CATALOG_IMAGES_PER_ASSET_TYPE,
  MAX_CATALOG_IMAGE_BYTES,
  catalogImageObjectKey,
  catalogImageUrl,
  confirmCatalogImageUpload,
  listCatalogImages,
  removeCatalogImage,
  reorderCatalogImages,
  requestCatalogImageUpload,
  sweepPendingCatalogImages,
} from '../../../../server/contexts/catalog/catalog-image'
import {
  AssetTypeNotFoundError,
  CatalogImageLimitReachedError,
  CatalogImageNotFoundError,
  CatalogImageSequenceMismatchError,
} from '../../../../server/contexts/catalog/types'
import { createFakeCatalogImageGateway, createFakeCatalogImageRepository } from './fake-catalog-image-repository'

// D-78: Operator-uploaded catalog images.
const tenantA = '11111111-1111-1111-1111-111111111111' as TenantId
const tenantB = '22222222-2222-2222-2222-222222222222' as TenantId
const operatorId = '33333333-3333-3333-3333-333333333333'
const assetTypeId = 7

let repo: ReturnType<typeof createFakeCatalogImageRepository>
let gateway: ReturnType<typeof createFakeCatalogImageGateway>
let seq = 0
const nextId = () => `00000000-0000-4000-8000-${String(++seq).padStart(12, '0')}`

beforeEach(() => {
  repo = createFakeCatalogImageRepository([
    { tenantId: tenantA, id: assetTypeId },
    { tenantId: tenantB, id: 99 },
  ])
  gateway = createFakeCatalogImageGateway()
})

async function request(contentType: 'image/webp' | 'image/jpeg' = 'image/webp', tenantId = tenantA, id = assetTypeId) {
  return requestCatalogImageUpload(repo, gateway, {
    tenantId,
    assetTypeId: id,
    operatorId,
    catalogImageId: nextId(),
    contentType,
  })
}

async function addConfirmed(bytes = 50_000) {
  const { catalogImage } = await request()
  gateway.upload(catalogImage.objectKey, bytes)
  const result = await confirmCatalogImageUpload(repo, gateway, {
    tenantId: tenantA,
    assetTypeId,
    catalogImageId: catalogImage.id,
  })
  if (result.outcome !== 'confirmed') throw new Error(result.outcome)
  return result.catalogImage
}

describe('catalog image keys and URLs', () => {
  it('builds a Tenant-prefixed key whose extension follows the type, served same-origin (D-53)', () => {
    expect(catalogImageObjectKey(tenantA, 7, 'abc', 'image/webp')).toBe(`${tenantA}/7/abc.webp`)
    expect(catalogImageObjectKey(tenantA, 7, 'abc', 'image/jpeg')).toBe(`${tenantA}/7/abc.jpg`)
    expect(catalogImageUrl(`${tenantA}/7/abc.webp`)).toBe(`/catalog-img/${tenantA}/7/abc.webp`)
  })
})

describe('requestCatalogImageUpload', () => {
  it('creates a pending image, attributed, and signs a PUT for its key and type', async () => {
    const { catalogImage, uploadUrl, contentType } = await request('image/jpeg')
    expect(catalogImage).toMatchObject({ status: 'pending', position: null, createdByOperatorId: operatorId })
    expect(catalogImage.objectKey).toMatch(/\.jpg$/)
    expect(uploadUrl).toContain(catalogImage.objectKey)
    expect(contentType).toBe('image/jpeg')
  })

  it('refuses an AssetType of another Tenant (FR-33)', async () => {
    await expect(request('image/webp', tenantA, 99)).rejects.toThrow(AssetTypeNotFoundError)
  })

  it('refuses once the AssetType has the maximum number of images', async () => {
    for (let i = 0; i < MAX_CATALOG_IMAGES_PER_ASSET_TYPE; i++) await addConfirmed()
    await expect(request()).rejects.toThrow(CatalogImageLimitReachedError)
  })
})

describe('confirmCatalogImageUpload (D-40)', () => {
  it('is not listed until the object exists; then it takes the next position', async () => {
    const { catalogImage } = await request()
    await expect(
      confirmCatalogImageUpload(repo, gateway, { tenantId: tenantA, assetTypeId, catalogImageId: catalogImage.id }),
    ).resolves.toEqual({ outcome: 'not_yet_uploaded' })
    expect(await listCatalogImages(repo, { tenantId: tenantA, assetTypeId })).toEqual([])

    const first = await addConfirmed()
    gateway.upload(catalogImage.objectKey, 1234)
    const result = await confirmCatalogImageUpload(repo, gateway, {
      tenantId: tenantA,
      assetTypeId,
      catalogImageId: catalogImage.id,
    })
    expect(first.position).toBe(0)
    expect(result).toMatchObject({ outcome: 'confirmed', catalogImage: { position: 1, byteSize: 1234 } })
  })

  it('is idempotent', async () => {
    const image = await addConfirmed()
    const again = await confirmCatalogImageUpload(repo, gateway, { tenantId: tenantA, assetTypeId, catalogImageId: image.id })
    expect(again).toMatchObject({ outcome: 'confirmed', catalogImage: { id: image.id, position: 0 } })
  })

  it('discards an oversized upload, row and object', async () => {
    const { catalogImage } = await request()
    gateway.upload(catalogImage.objectKey, MAX_CATALOG_IMAGE_BYTES + 1)
    const result = await confirmCatalogImageUpload(repo, gateway, {
      tenantId: tenantA,
      assetTypeId,
      catalogImageId: catalogImage.id,
    })
    expect(result).toEqual({ outcome: 'oversized', contentLength: MAX_CATALOG_IMAGE_BYTES + 1 })
    expect(repo.all()).toEqual([])
    expect(gateway.objects.has(catalogImage.objectKey)).toBe(false)
  })

  it('refuses an image of another AssetType', async () => {
    const { catalogImage } = await request()
    await expect(
      confirmCatalogImageUpload(repo, gateway, { tenantId: tenantA, assetTypeId: 8, catalogImageId: catalogImage.id }),
    ).rejects.toThrow(CatalogImageNotFoundError)
  })

  it('decides the limit at confirmation, when two uploads raced past the request check', async () => {
    for (let i = 0; i < MAX_CATALOG_IMAGES_PER_ASSET_TYPE - 1; i++) await addConfirmed()
    const a = await request()
    const b = await request()
    gateway.upload(a.catalogImage.objectKey, 10)
    gateway.upload(b.catalogImage.objectKey, 10)
    await confirmCatalogImageUpload(repo, gateway, { tenantId: tenantA, assetTypeId, catalogImageId: a.catalogImage.id })
    await expect(
      confirmCatalogImageUpload(repo, gateway, { tenantId: tenantA, assetTypeId, catalogImageId: b.catalogImage.id }),
    ).rejects.toThrow(CatalogImageLimitReachedError)
    expect(gateway.objects.has(b.catalogImage.objectKey)).toBe(false)
    expect(await listCatalogImages(repo, { tenantId: tenantA, assetTypeId })).toHaveLength(MAX_CATALOG_IMAGES_PER_ASSET_TYPE)
  })
})

describe('removeCatalogImage', () => {
  it('removes row and object and renumbers so position 0 stays primary', async () => {
    const first = await addConfirmed()
    const second = await addConfirmed()
    const remaining = await removeCatalogImage(repo, gateway, { tenantId: tenantA, assetTypeId, catalogImageId: first.id })
    expect(remaining.map((i) => [i.id, i.position])).toEqual([[second.id, 0]])
    expect(gateway.objects.has(first.objectKey)).toBe(false)
  })

  it('refuses an unknown image', async () => {
    await expect(
      removeCatalogImage(repo, gateway, { tenantId: tenantA, assetTypeId, catalogImageId: nextId() }),
    ).rejects.toThrow(CatalogImageNotFoundError)
  })
})

describe('reorderCatalogImages', () => {
  it('rewrites the order; the first becomes primary', async () => {
    const a = await addConfirmed()
    const b = await addConfirmed()
    const c = await addConfirmed()
    const result = await reorderCatalogImages(repo, { tenantId: tenantA, assetTypeId, catalogImageIds: [c.id, a.id, b.id] })
    expect(result.map((i) => i.id)).toEqual([c.id, a.id, b.id])
    expect(result.map((i) => i.position)).toEqual([0, 1, 2])
  })

  it('must name every image exactly once', async () => {
    const a = await addConfirmed()
    const b = await addConfirmed()
    for (const ids of [[a.id], [a.id, a.id], [a.id, b.id, nextId()]]) {
      await expect(
        reorderCatalogImages(repo, { tenantId: tenantA, assetTypeId, catalogImageIds: ids }),
      ).rejects.toThrow(CatalogImageSequenceMismatchError)
    }
  })
})

describe('sweepPendingCatalogImages', () => {
  it('confirms a late upload and removes an abandoned one, leaving recent ones alone', async () => {
    const now = new Date()
    const old = new Date(now.getTime() - 60 * 60 * 1000)
    const late = await request()
    const abandoned = await request()
    const recent = await request()
    repo.age(late.catalogImage.id, old)
    repo.age(abandoned.catalogImage.id, old)
    gateway.upload(late.catalogImage.objectKey, 100)

    const result = await sweepPendingCatalogImages(repo, gateway, { tenantId: tenantA, now })

    expect(result).toEqual({ confirmedCount: 1, removedCount: 1 })
    const ids = repo.all().map((r) => [r.id, r.status])
    expect(ids).toEqual([
      [late.catalogImage.id, 'confirmed'],
      [recent.catalogImage.id, 'pending'],
    ])
  })
})
