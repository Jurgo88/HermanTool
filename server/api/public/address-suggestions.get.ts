import { z } from 'zod'
import { getHeader, getRequestIP } from 'h3'
import { createSuggestLimiter } from '../../utils/address-suggest-limit'
import {
  createAddressSuggestGateway,
  createLogisticsDeliveryDeps,
} from '../../utils/logistics-delivery-deps'
import { getSeededTenantId } from '../../utils/tenant'
import { getTenantSettings } from '../../utils/tenant-settings'

// S-03 (D-74; #271): address suggestions while the Customer types the
// Delivery address. A Visitor read; nothing written, nothing cached (the
// provider's terms forbid it). The Mapy.com key stays on the server.
// Without a key, or when the provider fails, the answer is an empty list:
// the Customer can always type the address in full.
const querySchema = z.object({ q: z.string().trim().min(3).max(150) })

const limiter = createSuggestLimiter()

export default defineEventHandler(async (event) => {
  const parsed = querySchema.safeParse(getQuery(event))
  if (!parsed.success) return { suggestions: [] }

  const gateway = createAddressSuggestGateway(event)
  if (!gateway) return { suggestions: [] }

  const ip = getHeader(event, 'x-nf-client-connection-ip') ?? getRequestIP(event) ?? 'unknown'
  if (!limiter.allow(ip)) {
    throw createError({
      statusCode: 429,
      statusMessage: 'Too many address suggestions.',
      data: { code: 'AddressSuggestLimitError' },
    })
  }

  try {
    // #274: addresses near the shop first, as the price is computed from it.
    const { sql } = createLogisticsDeliveryDeps(event)
    const settings = await getTenantSettings(sql, await getSeededTenantId(sql))
    return {
      suggestions: await gateway.suggestAddresses(parsed.data.q, settings.deliveryOriginAddress),
    }
  } catch {
    return { suggestions: [] }
  }
})
