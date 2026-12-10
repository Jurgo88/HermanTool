import { useRuntimeConfig } from '#imports'
import { createMapyStaticMapGateway } from '../contexts/logistics-delivery'
import { getSharedDatabaseClient } from '../utils/db'
import { getSeededTenantId } from '../utils/tenant'
import { getTenantSettings } from '../utils/tenant-settings'

// S-01 (D-59, D-42; #302): the static map of the shop, served same-origin
// so the Visitor's browser never talks to the maps provider and gets no
// cookie, and the key stays on the server. 404 when no key is configured or
// the shop's position is unknown: the page then shows the map link only.
// Only the Visitor's own browser may keep the image (private): nothing is
// cached on our side or a shared cache (Mapy.com terms §4.6.2).
export default defineEventHandler(async (event) => {
  const config = useRuntimeConfig(event)
  if (!config.mapyApiKey) throw createError({ statusCode: 404 })
  const sql = getSharedDatabaseClient(config.databaseUrl)
  const settings = await getTenantSettings(sql, await getSeededTenantId(sql))
  const position = settings.deliveryOriginPosition
  if (!position) throw createError({ statusCode: 404 })

  try {
    const image = await createMapyStaticMapGateway({ apiKey: config.mapyApiKey }).shopMap(position)
    setResponseHeaders(event, {
      'Content-Type': image.contentType,
      'Cache-Control': 'private, max-age=86400',
    })
    return Buffer.from(image.body)
  } catch {
    throw createError({ statusCode: 502 })
  }
})
