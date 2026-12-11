import { z } from 'zod'
import { MARKETING_CONSENT_TEXT_VERSION } from '#shared/marketing-consent'
import {
  createPostgresMarketingConsentRepository,
  setProfileMarketingConsent,
} from '../../contexts/customer-identity-compliance'
import { translateCustomerIdentityComplianceError } from '../../utils/customer-identity-compliance-deps'
import { requireCustomerProfile } from '../../utils/customer-session'

const bodySchema = z.object({ granted: z.boolean(), version: z.string().max(100).optional() })

// D-82, #216: the marketing choice made in the CustomerProfile — a yes
// names the text version shown (refused if it is not the current one).
export default defineEventHandler(async (event) => {
  const body = await readValidatedBody(event, bodySchema.parse)
  const { profile, sql } = await requireCustomerProfile(event)
  try {
    const granted = await setProfileMarketingConsent(
      createPostgresMarketingConsentRepository(sql),
      {
        tenantId: profile.tenantId,
        profile,
        granted: body.granted,
        shownVersion: body.version,
        currentVersion: MARKETING_CONSENT_TEXT_VERSION,
      },
    )
    return { marketingConsent: granted }
  } catch (err) {
    translateCustomerIdentityComplianceError(err)
  }
})
