import { z } from 'zod'
import {
  createPostgresCustomerProfileRepository,
  deleteCustomerProfileAddress,
} from '../../../contexts/customer-identity-compliance'
import { translateCustomerIdentityComplianceError } from '../../../utils/customer-identity-compliance-deps'
import { requireCustomerProfile } from '../../../utils/customer-session'

const paramsSchema = z.object({ id: z.coerce.number().int().positive() })

// D-82: removes one of the signed-in person's own addresses.
export default defineEventHandler(async (event) => {
  const { id } = await getValidatedRouterParams(event, paramsSchema.parse)
  const { profile, sql } = await requireCustomerProfile(event)
  try {
    await deleteCustomerProfileAddress(createPostgresCustomerProfileRepository(sql), {
      tenantId: profile.tenantId,
      profileId: profile.id,
      addressId: id,
    })
    return { deleted: true }
  } catch (err) {
    translateCustomerIdentityComplianceError(err)
  }
})
