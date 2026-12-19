import type { TenantId } from '../../contexts/_shared'
import { createCatalogImageDeps } from '../../utils/catalog-deps'

// D-78, D-53: serves a confirmed catalog image same-origin, streamed from
// the catalog-images bucket. Keys are never reused, so the response is
// cached forever by the browser and by Cloudflare's CDN (D-96).
//
// The key is checked against the table before R2 is asked: a pending or
// removed image is never served, and nothing outside the table's keys
// can be read from the bucket. The key's first segment is its Tenant
// (D-78), so the check is Tenant-scoped like every other query (FR-33).
const KEY_PATTERN = /^[0-9a-f-]{36}\/\d+\/[0-9a-f-]{36}\.(?:webp|jpg)$/

export default defineEventHandler(async (event) => {
  const key = getRouterParam(event, 'key') ?? ''
  if (!KEY_PATTERN.test(key)) throw createError({ statusCode: 404, statusMessage: 'Not found.' })

  const tenantId = key.slice(0, key.indexOf('/')) as TenantId
  const { imageRepo, imageGateway } = createCatalogImageDeps(event)
  if (!(await imageRepo.isConfirmedObjectKey(tenantId, key))) {
    throw createError({ statusCode: 404, statusMessage: 'Not found.' })
  }

  const object = await imageGateway.getObject(key)
  if (!object) throw createError({ statusCode: 404, statusMessage: 'Not found.' })

  setResponseHeaders(event, {
    'Content-Type': object.contentType,
    'Cache-Control': 'public, max-age=31536000, immutable',
    'Cloudflare-CDN-Cache-Control': 'public, max-age=31536000, immutable',
    'X-Content-Type-Options': 'nosniff',
    ...(object.contentLength != null ? { 'Content-Length': String(object.contentLength) } : {}),
    ...(object.etag ? { ETag: object.etag } : {}),
  })
  return sendStream(event, object.body)
})
