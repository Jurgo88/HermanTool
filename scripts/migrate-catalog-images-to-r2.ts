// D-78: one-off move of the photographs shipped under public/catalog/
// (D-56) into the catalog-images R2 bucket, as each AssetType's primary
// CatalogImage. Reads asset_types.image_file — the last time anything
// does — and goes through the same domain operations as an upload from
// S-19 (pending row, object, HEAD-checked confirmation, D-40).
//
//   pnpm catalog:migrate-images --operator <owner's operator uuid>          # dry run
//   pnpm catalog:migrate-images --operator <uuid> --apply                 # write
//
// Idempotent: an AssetType that already has a confirmed image is skipped.
// Every row is attributed to the given Operator (FR-34).
import { randomUUID } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { TenantId } from '../server/contexts/_shared'
import {
  confirmCatalogImageUpload,
  createPostgresCatalogImageRepository,
  createR2CatalogImageGateway,
  requestCatalogImageUpload,
} from '../server/contexts/catalog'
import { createDatabaseClient } from '../server/utils/db'
import { getSeededTenantId } from '../server/utils/tenant'

const SOURCE_DIR = 'public/catalog'

function arg(name: string): string | undefined {
  const index = process.argv.indexOf(name)
  return index >= 0 ? process.argv[index + 1] : undefined
}

function env(name: string): string {
  const value = process.env[name]
  if (!value) throw new Error(`${name} is not set.`)
  return value
}

async function main() {
  const operatorId = arg('--operator')
  const apply = process.argv.includes('--apply')
  if (!operatorId) throw new Error('Pass --operator <uuid> (the owner, FR-34).')

  if (!process.env.NUXT_DATABASE_URL && existsSync('.env')) process.loadEnvFile('.env')
  const databaseUrl = env('NUXT_DATABASE_URL')
  const bucket = env('NUXT_R2_BUCKET_CATALOG_IMAGES')
  console.log(
    `Database: ${new URL(databaseUrl).host}  Bucket: ${bucket}${apply ? '' : '  (dry run — nothing is written)'}`,
  )

  const sql = createDatabaseClient(databaseUrl)
  try {
    const tenantId: TenantId = await getSeededTenantId(sql)
    const [operator] = await sql<{ id: string; tenant_id: string; display_name: string }[]>`
      select id, tenant_id, display_name from operators where id = ${operatorId}
    `
    if (!operator) throw new Error(`No Operator ${operatorId}.`)
    if (operator.tenant_id !== tenantId) throw new Error(`Operator ${operatorId} is not in the seeded Tenant.`)
    console.log(`Attributed to: ${operator.display_name}`)

    const candidates = await sql<{ id: number; name: string; image_file: string; image_count: number }[]>`
      select a.id, a.name, a.image_file,
        (select count(*)::int from catalog_images i
         where i.tenant_id = a.tenant_id and i.asset_type_id = a.id and i.status = 'confirmed') as image_count
      from asset_types a
      where a.tenant_id = ${tenantId} and a.image_file is not null
      order by a.name
    `

    const repo = createPostgresCatalogImageRepository(sql)
    const gateway = createR2CatalogImageGateway({
      accessKeyId: env('NUXT_R2_ACCESS_KEY_ID'),
      secretAccessKey: env('NUXT_R2_SECRET_ACCESS_KEY'),
      endpoint: env('NUXT_R2_ENDPOINT'),
      bucket,
    })

    let moved = 0
    let skipped = 0
    const missing: string[] = []
    for (const assetType of candidates) {
      if (assetType.image_count > 0) {
        skipped++
        console.log(`  = ${assetType.name}: already has ${assetType.image_count} image(s), skipped`)
        continue
      }
      const path = join(SOURCE_DIR, assetType.image_file)
      if (!existsSync(path)) {
        missing.push(`${assetType.name} (${assetType.image_file})`)
        continue
      }
      console.log(`  + ${assetType.name}: ${assetType.image_file}`)
      if (!apply) continue

      const { catalogImage } = await requestCatalogImageUpload(repo, gateway, {
        tenantId,
        assetTypeId: assetType.id,
        operatorId,
        catalogImageId: randomUUID(),
        contentType: 'image/webp',
      })
      await gateway.putObject(catalogImage.objectKey, readFileSync(path), 'image/webp')
      const result = await confirmCatalogImageUpload(repo, gateway, {
        tenantId,
        assetTypeId: assetType.id,
        catalogImageId: catalogImage.id,
      })
      if (result.outcome !== 'confirmed') throw new Error(`${assetType.name}: ${result.outcome}`)
      moved++
    }

    if (missing.length) console.log(`\nNo file under ${SOURCE_DIR} for: ${missing.join(', ')}`)
    if (!apply) {
      console.log(`\nDry run: ${candidates.length - skipped - missing.length} to move, ${skipped} skipped. Re-run with --apply.`)
      return
    }
    console.log(`\nMoved ${moved} images, skipped ${skipped}.`)
  } finally {
    await sql.end()
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err)
  process.exit(1)
})
