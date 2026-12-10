import { z } from 'zod'
import { useRuntimeConfig } from '#imports'
import { getSharedDatabaseClient } from '../../../utils/db'
import { requireOperator } from '../../../utils/operator-session'
import { InvalidPublicContactError } from '../../../utils/shop-info'
import { setPublicContact } from '../../../utils/tenant-settings'

const bodySchema = z.object({
  phone: z.string().max(40).nullable(),
  email: z.string().max(254).nullable(),
})

// S-27 (D-59; #301): the phone and e-mail shown on the public surface.
// Attributed to the signed-in Operator (FR-34), Tenant from the session
// (FR-33). Not PIN-gated, like the other admin policy values.
export default defineEventHandler(async (event) => {
  const operator = await requireOperator(event)
  const body = await readValidatedBody(event, bodySchema.parse)
  const sql = getSharedDatabaseClient(useRuntimeConfig(event).databaseUrl)
  try {
    return await setPublicContact(sql, {
      tenantId: operator.tenantId,
      phone: body.phone,
      email: body.email,
      operatorId: operator.id,
    })
  } catch (err) {
    if (err instanceof InvalidPublicContactError) {
      throw createError({ statusCode: 400, statusMessage: err.message, data: { code: err.name } })
    }
    throw err
  }
})
