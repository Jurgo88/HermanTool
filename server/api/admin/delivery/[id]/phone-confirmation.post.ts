import { z } from 'zod'
import { confirmDeliveryByPhone } from '../../../../contexts/logistics-delivery'
import { requireOperator } from '../../../../utils/operator-session'
import {
  createLogisticsDeliveryDeps,
  getPositiveIdParam,
  translateLogisticsDeliveryError,
} from '../../../../utils/logistics-delivery-deps'

const bodySchema = z.object({
  // A different time agreed on the call ("HH:MM"), or null: as requested.
  agreedTime: z.string().nullable(),
})

// S-29 (D-75, D-80; #321): the Operator records the phone call that
// confirms a leg's time. No PIN — not money, not evidence — attributed to
// the signed-in Operator (FR-34, D-16). Tenant-scoped (FR-33).
export default defineEventHandler(async (event) => {
  const operator = await requireOperator(event)
  const deliveryId = getPositiveIdParam(event, 'id')
  const body = await readValidatedBody(event, bodySchema.parse)
  const { repo } = createLogisticsDeliveryDeps(event)
  try {
    return await confirmDeliveryByPhone(repo, {
      tenantId: operator.tenantId,
      deliveryId,
      operatorId: operator.id,
      agreedTime: body.agreedTime,
    })
  } catch (err) {
    translateLogisticsDeliveryError(err)
  }
})
