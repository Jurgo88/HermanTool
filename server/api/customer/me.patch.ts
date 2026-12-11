import { z } from 'zod'
import {
  createPostgresCustomerProfileRepository,
  updateCustomerProfileDetails,
} from '../../contexts/customer-identity-compliance'
import { requireCustomerProfile } from '../../utils/customer-session'
import { translateCustomerIdentityComplianceError } from '../../utils/customer-identity-compliance-deps'

const bodySchema = z.object({ name: z.string().max(500), phone: z.string().max(100) })

// D-82: name and phone in the CustomerProfile. Past Customers are not
// rewritten (D-14) — only future checkouts are prefilled with the change.
export default defineEventHandler(async (event) => {
  const body = await readValidatedBody(event, bodySchema.parse)
  const { profile, sql } = await requireCustomerProfile(event)
  try {
    const updated = await updateCustomerProfileDetails(
      createPostgresCustomerProfileRepository(sql),
      {
        tenantId: profile.tenantId,
        profileId: profile.id,
        ...body,
      },
    )
    return { name: updated.name, phone: updated.phone }
  } catch (err) {
    translateCustomerIdentityComplianceError(err)
  }
})
