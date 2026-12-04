import { z } from 'zod'
import { requireOperator } from '../../../utils/operator-session'
import { createLogisticsDeliveryDeps } from '../../../utils/logistics-delivery-deps'
import { setDeliverySettings } from '../../../utils/tenant-settings'

// Minor units of EUR (D-21). null clears a value: no Delivery is offered
// without the per-km rate and the origin address (D-74); the flat fee is
// optional; no maximum distance = no limit.
const amount = z.number().int().nonnegative().max(100_000_00).nullable()
const bodySchema = z.object({
  flatFeeCents: amount,
  perKmCents: amount,
  originAddress: z.string().trim().max(300).nullable(),
  maxDistanceKm: z.number().int().min(1).max(1000).nullable(),
})

// S-29 (D-66, D-74; #217, #268): the Tenant's Delivery settings. Attributed (FR-34).
export default defineEventHandler(async (event) => {
  const operator = await requireOperator(event)
  const body = await readValidatedBody(event, bodySchema.parse)
  const { sql } = createLogisticsDeliveryDeps(event)
  const settings = await setDeliverySettings(sql, {
    tenantId: operator.tenantId,
    flatFeeCents: body.flatFeeCents,
    perKmCents: body.perKmCents,
    originAddress: body.originAddress,
    maxDistanceKm: body.maxDistanceKm,
    operatorId: operator.id,
  })
  return {
    flatFee: settings.deliveryFlatFee,
    perKmRate: settings.deliveryPerKmRate,
    originAddress: settings.deliveryOriginAddress,
    maxDistanceKm: settings.deliveryMaxDistanceKm,
  }
})
