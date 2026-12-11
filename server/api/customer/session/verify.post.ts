import { z } from 'zod'
import {
  createPostgresCustomerProfileRepository,
  ensureCustomerProfile,
} from '../../../contexts/customer-identity-compliance'
import { linkGuestGroupsByEmail } from '../../../utils/customer-profile-links'
import {
  CustomerSignInLinkInvalidError,
  verifyCustomerSignIn,
} from '../../../utils/customer-session'
import { getSharedDatabaseClient } from '../../../utils/db'
import { getSeededTenantId } from '../../../utils/tenant'

const bodySchema = z.object({ code: z.string().min(1).max(500) })

// D-82: the e-mailed link lands on /prihlasenie/overenie, whose page posts
// the code here. Exchanged with this browser's PKCE verifier; the first
// sign-in creates the CustomerProfile and links earlier guest groups with
// the same, now verified, e-mail (owner decision).
export default defineEventHandler(async (event) => {
  const { code } = await readValidatedBody(event, bodySchema.parse)
  try {
    const { authIdentityId, email } = await verifyCustomerSignIn(event, code)
    const sql = getSharedDatabaseClient(useRuntimeConfig(event).databaseUrl)
    const tenantId = await getSeededTenantId(sql)
    const { profile, created } = await ensureCustomerProfile(
      createPostgresCustomerProfileRepository(sql),
      {
        tenantId,
        authIdentityId,
        email,
      },
    )
    const linkedGroups = created
      ? await linkGuestGroupsByEmail(sql, {
          tenantId,
          profileId: profile.id,
          emailNormalised: profile.emailNormalised,
        })
      : 0
    return { created, linkedGroups }
  } catch (err) {
    if (err instanceof CustomerSignInLinkInvalidError) {
      throw createError({ statusCode: 400, statusMessage: err.message, data: { code: err.name } })
    }
    throw err
  }
})
