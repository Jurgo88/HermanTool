import { z } from 'zod'
import {
  addCustomerProfileAddress,
  createPostgresCustomerProfileRepository,
} from '../../../contexts/customer-identity-compliance'
import { translateCustomerIdentityComplianceError } from '../../../utils/customer-identity-compliance-deps'
import { requireCustomerProfile } from '../../../utils/customer-session'

const bodySchema = z.object({
  label: z.string().max(200).default(''),
  address: z.string().max(500),
})

// D-82: a Delivery address kept in the CustomerProfile (text, as D-74 takes it).
export default defineEventHandler(async (event) => {
  const body = await readValidatedBody(event, bodySchema.parse)
  const { profile, sql } = await requireCustomerProfile(event)
  try {
    return await addCustomerProfileAddress(createPostgresCustomerProfileRepository(sql), {
      tenantId: profile.tenantId,
      profileId: profile.id,
      ...body,
    })
  } catch (err) {
    translateCustomerIdentityComplianceError(err)
  }
})
