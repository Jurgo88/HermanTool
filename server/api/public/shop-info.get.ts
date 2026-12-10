import { useRuntimeConfig } from '#imports'
import { getSharedDatabaseClient } from '../../utils/db'
import { shopInfoOf } from '../../utils/shop-info'
import { getSeededTenantId } from '../../utils/tenant'
import { getTenantSettings } from '../../utils/tenant-settings'

// S-01, S-07, footer (D-59; #301, #302, #303): opening hours (also the
// pickup and return hours), the public phone and e-mail, the shop address
// and its map link, for a Visitor; nothing written, no cookie. D-01: the
// single seeded Tenant, as on every public route (FR-33 scoping by it).
// shopInfoOf decides the fields; nothing else from the settings leaves.
export default defineEventHandler(async (event) => {
  const config = useRuntimeConfig(event)
  const sql = getSharedDatabaseClient(config.databaseUrl)
  const tenantId = await getSeededTenantId(sql)
  const settings = await getTenantSettings(sql, tenantId)
  return shopInfoOf(settings, { mapConfigured: Boolean(config.mapyApiKey) })
})
