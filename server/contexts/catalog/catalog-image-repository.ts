// Data access for CatalogImage (D-78), behind a narrow interface so
// ./catalog-image.ts is testable without a database (Part 4 §14.2). Every
// method takes tenantId first (FR-33), as in ./repository.ts.
import type postgres from 'postgres'
import type { TenantId } from '../_shared'
import type { CatalogImage, CatalogImageStatus } from './types'

export interface NewPendingCatalogImage {
  id: string
  assetTypeId: number
  objectKey: string
  operatorId: string
}

export interface CatalogImageRepository {
  // Takes a row lock on the AssetType so that two confirmations for the
  // same AssetType never pick the same position or both pass the limit.
  // false when the AssetType does not exist for this Tenant. Call inside
  // transaction().
  lockAssetType(tenantId: TenantId, assetTypeId: number): Promise<boolean>

  insertPending(tenantId: TenantId, params: NewPendingCatalogImage): Promise<CatalogImage>

  getCatalogImage(tenantId: TenantId, catalogImageId: string): Promise<CatalogImage | null>

  // Confirmed images in position order.
  listConfirmed(tenantId: TenantId, assetTypeId: number): Promise<CatalogImage[]>

  confirm(
    tenantId: TenantId,
    catalogImageId: string,
    params: { position: number; byteSize: number; now: Date },
  ): Promise<CatalogImage>

  deleteCatalogImage(tenantId: TenantId, catalogImageId: string): Promise<void>

  // Sets position = index for every id, in one statement. The unique
  // constraint is deferred, so the swap does not collide mid-statement.
  setPositions(tenantId: TenantId, assetTypeId: number, catalogImageIds: string[]): Promise<void>

  listPendingOlderThan(tenantId: TenantId, cutoff: Date): Promise<CatalogImage[]>

  // The serving route's check: is this a confirmed image's key?
  isConfirmedObjectKey(tenantId: TenantId, objectKey: string): Promise<boolean>

  transaction<T>(fn: (repo: CatalogImageRepository) => Promise<T>): Promise<T>
}

interface CatalogImageRow {
  id: string
  tenant_id: string
  asset_type_id: number
  object_key: string
  status: CatalogImageStatus
  position: number | null
  byte_size: number | null
  created_by_operator_id: string
  created_at: Date
  confirmed_at: Date | null
}

function mapCatalogImage(row: CatalogImageRow): CatalogImage {
  return {
    id: row.id,
    tenantId: row.tenant_id as TenantId,
    assetTypeId: row.asset_type_id,
    objectKey: row.object_key,
    status: row.status,
    position: row.position,
    byteSize: row.byte_size,
    createdByOperatorId: row.created_by_operator_id,
    createdAt: row.created_at,
    confirmedAt: row.confirmed_at,
  }
}

export function createPostgresCatalogImageRepository(
  sql: postgres.Sql | postgres.TransactionSql,
): CatalogImageRepository {
  const repo: CatalogImageRepository = {
    async lockAssetType(tenantId, assetTypeId) {
      const rows = await sql`
        select 1 from asset_types
        where tenant_id = ${tenantId} and id = ${assetTypeId}
        for update
      `
      return rows.length > 0
    },

    async insertPending(tenantId, { id, assetTypeId, objectKey, operatorId }) {
      const rows = await sql<CatalogImageRow[]>`
        insert into catalog_images (id, tenant_id, asset_type_id, object_key, created_by_operator_id)
        values (${id}, ${tenantId}, ${assetTypeId}, ${objectKey}, ${operatorId})
        returning *
      `
      return mapCatalogImage(rows[0]!)
    },

    async getCatalogImage(tenantId, catalogImageId) {
      const rows = await sql<CatalogImageRow[]>`
        select * from catalog_images where tenant_id = ${tenantId} and id = ${catalogImageId}
      `
      return rows[0] ? mapCatalogImage(rows[0]) : null
    },

    async listConfirmed(tenantId, assetTypeId) {
      const rows = await sql<CatalogImageRow[]>`
        select * from catalog_images
        where tenant_id = ${tenantId} and asset_type_id = ${assetTypeId} and status = 'confirmed'
        order by position
      `
      return rows.map(mapCatalogImage)
    },

    async confirm(tenantId, catalogImageId, { position, byteSize, now }) {
      const rows = await sql<CatalogImageRow[]>`
        update catalog_images
        set status = 'confirmed', position = ${position}, byte_size = ${byteSize}, confirmed_at = ${now}
        where tenant_id = ${tenantId} and id = ${catalogImageId}
        returning *
      `
      return mapCatalogImage(rows[0]!)
    },

    async deleteCatalogImage(tenantId, catalogImageId) {
      await sql`delete from catalog_images where tenant_id = ${tenantId} and id = ${catalogImageId}`
    },

    async setPositions(tenantId, assetTypeId, catalogImageIds) {
      if (catalogImageIds.length === 0) return
      // with ordinality counts from 1; positions start at 0.
      await sql`
        update catalog_images c
        set position = (o.ord - 1)::smallint
        from unnest(${catalogImageIds}::uuid[]) with ordinality as o(id, ord)
        where c.tenant_id = ${tenantId} and c.asset_type_id = ${assetTypeId}
          and c.status = 'confirmed' and c.id = o.id
      `
    },

    async listPendingOlderThan(tenantId, cutoff) {
      const rows = await sql<CatalogImageRow[]>`
        select * from catalog_images
        where tenant_id = ${tenantId} and status = 'pending' and created_at < ${cutoff}
        order by created_at
      `
      return rows.map(mapCatalogImage)
    },

    async isConfirmedObjectKey(tenantId, objectKey) {
      const rows = await sql`
        select 1 from catalog_images
        where tenant_id = ${tenantId} and object_key = ${objectKey} and status = 'confirmed'
      `
      return rows.length > 0
    },

    async transaction<T>(fn: (repo: CatalogImageRepository) => Promise<T>) {
      if (!('begin' in sql)) {
        throw new Error('Nested transactions are not supported — this repository is already bound to one.')
      }
      return sql.begin((trx) => fn(createPostgresCatalogImageRepository(trx))) as Promise<T>
    },
  }

  return repo
}
