// In-memory stand-ins for CatalogImageRepository and the catalog-images
// bucket (D-78), so ./catalog-image.test.ts runs without a database or R2.
// Tenant-scoped exactly like the real queries.
import type { TenantId } from '../../../../server/contexts/_shared'
import type { CatalogImageRepository } from '../../../../server/contexts/catalog/catalog-image-repository'
import type { CatalogImageStorageGateway } from '../../../../server/contexts/catalog/r2-gateway'
import type { CatalogImage } from '../../../../server/contexts/catalog/types'

export function createFakeCatalogImageRepository(
  assetTypes: { tenantId: TenantId; id: number }[],
): CatalogImageRepository & { all: () => CatalogImage[]; age: (id: string, createdAt: Date) => void } {
  const rows: CatalogImage[] = []
  const find = (tenantId: TenantId, id: string) => rows.find((r) => r.tenantId === tenantId && r.id === id)
  const confirmedOf = (tenantId: TenantId, assetTypeId: number) =>
    rows
      .filter((r) => r.tenantId === tenantId && r.assetTypeId === assetTypeId && r.status === 'confirmed')
      .sort((a, b) => a.position! - b.position!)
      .map((r) => ({ ...r }))

  const repo: CatalogImageRepository & { all: () => CatalogImage[]; age: (id: string, createdAt: Date) => void } = {
    all: () => rows.map((r) => ({ ...r })),
    age: (id, createdAt) => {
      const row = rows.find((r) => r.id === id)
      if (row) row.createdAt = createdAt
    },
    async lockAssetType(tenantId, assetTypeId) {
      return assetTypes.some((a) => a.tenantId === tenantId && a.id === assetTypeId)
    },
    async insertPending(tenantId, { id, assetTypeId, objectKey, operatorId }) {
      const row: CatalogImage = {
        id,
        tenantId,
        assetTypeId,
        objectKey,
        status: 'pending',
        position: null,
        byteSize: null,
        createdByOperatorId: operatorId,
        createdAt: new Date(),
        confirmedAt: null,
      }
      rows.push(row)
      return { ...row }
    },
    async getCatalogImage(tenantId, id) {
      const row = find(tenantId, id)
      return row ? { ...row } : null
    },
    async listConfirmed(tenantId, assetTypeId) {
      return confirmedOf(tenantId, assetTypeId)
    },
    async confirm(tenantId, id, { position, byteSize, now }) {
      const row = find(tenantId, id)!
      Object.assign(row, { status: 'confirmed', position, byteSize, confirmedAt: now })
      return { ...row }
    },
    async deleteCatalogImage(tenantId, id) {
      const index = rows.findIndex((r) => r.tenantId === tenantId && r.id === id)
      if (index >= 0) rows.splice(index, 1)
    },
    async setPositions(tenantId, assetTypeId, ids) {
      ids.forEach((id, position) => {
        const row = find(tenantId, id)
        if (row && row.assetTypeId === assetTypeId && row.status === 'confirmed') row.position = position
      })
    },
    async listPendingOlderThan(tenantId, cutoff) {
      return rows.filter((r) => r.tenantId === tenantId && r.status === 'pending' && r.createdAt < cutoff)
    },
    async isConfirmedObjectKey(tenantId, objectKey) {
      return rows.some((r) => r.tenantId === tenantId && r.objectKey === objectKey && r.status === 'confirmed')
    },
    async transaction(fn) {
      return fn(repo)
    },
  }
  return repo
}

export function createFakeCatalogImageGateway(): CatalogImageStorageGateway & {
  objects: Map<string, number>
  upload: (key: string, bytes: number) => void
} {
  const objects = new Map<string, number>()
  return {
    objects,
    upload: (key, bytes) => objects.set(key, bytes),
    async generateUploadUrl(objectKey, contentType) {
      return { uploadUrl: `https://r2.test/${objectKey}?type=${contentType}`, expiresAt: new Date(Date.now() + 300_000) }
    },
    async statObject(objectKey) {
      const size = objects.get(objectKey)
      return size === undefined ? { exists: false, contentLength: null } : { exists: true, contentLength: size }
    },
    async getObject() {
      return null
    },
    async putObject(objectKey, body) {
      objects.set(objectKey, body.byteLength)
    },
    async deleteObject(objectKey) {
      objects.delete(objectKey)
    },
  }
}
