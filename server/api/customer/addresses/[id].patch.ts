import { z } from 'zod'
import {
  createPostgresCustomerProfileRepository,
  updateCustomerProfileAddress,
} from '../../../contexts/customer-identity-compliance'
import { translateCustomerIdentityComplianceError } from '../../../utils/customer-identity-compliance-deps'
import { requireCustomerProfile } from '../../../utils/customer-session'

const paramsSchema = z.object({ id: z.coerce.number().int().positive() })
const bodySchema = z.object({
  label: z.string().max(200).default(''),
  address: z.string().max(500),
})

// D-82: edits one of the signed-in person's own addresses (scoped to it).
export default defineEventHandler(async (event) => {
  const { id } = await getValidatedRouterParams(event, paramsSchema.parse)
  const body = await readValidatedBody(event, bodySchema.parse)
  const { profile, sql } = await requireCustomerProfile(event)
  try {
    return await updateCustomerProfileAddress(createPostgresCustomerProfileRepository(sql), {
      tenantId: profile.tenantId,
      profileId: profile.id,
      addressId: id,
      ...body,
    })
  } catch (err) {
    translateCustomerIdentityComplianceError(err)
  }
})
