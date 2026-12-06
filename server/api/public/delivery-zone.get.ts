import { DELIVERY_TIMES, isDeliveryOffered } from '../../contexts/logistics-delivery'
import { createLogisticsDeliveryDeps } from '../../utils/logistics-delivery-deps'
import { getSeededTenantId } from '../../utils/tenant'
import { deliverySettingsOf, getTenantSettings } from '../../utils/tenant-settings'

// S-03 (D-66, D-74; #217, #268): whether Delivery and Collection are offered
// and on what terms, for a Visitor; nothing written. Offered once the Tenant
// has set the per-km rate and the origin address. `mapPricing` is false
// when no Mapy.com key is configured: then the Customer can only ask to be
// called. The origin is the Tenant's public shop address.
export default defineEventHandler(async (event) => {
  const { sql } = createLogisticsDeliveryDeps(event)
  const tenantId = await getSeededTenantId(sql)
  const delivery = deliverySettingsOf(await getTenantSettings(sql, tenantId))
  const offered = isDeliveryOffered(delivery)
  return {
    offered,
    mapPricing: offered && Boolean(useRuntimeConfig(event).mapyApiKey),
    perKmRate: offered ? delivery.perKmRate : null,
    flatFee: offered ? delivery.flatFee : null,
    maxDistanceKm: offered ? delivery.maxDistanceKm : null,
    originAddress: offered ? delivery.originAddress : null,
    // #276: lets the address suggestions prefer the shop's surroundings.
    originPosition: offered ? (delivery.originPosition ?? null) : null,
    // D-75: the requested times the Customer picks from; the page computes none.
    deliveryTimes: offered ? DELIVERY_TIMES : [],
  }
})
