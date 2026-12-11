import { MARKETING_CONSENT_TEXT_VERSION } from '#shared/marketing-consent'
import {
  createPostgresCustomerProfileRepository,
  createPostgresMarketingConsentRepository,
  profileMarketingConsent,
} from '../../contexts/customer-identity-compliance'
import { requireCustomerProfile } from '../../utils/customer-session'

// D-82: the signed-in person's CustomerProfile — what prefills checkout and
// what /profil shows. 401 when nobody is signed in (the page then offers
// "Prihlásiť sa"). Never cached: personal data.
export default defineEventHandler(async (event) => {
  setResponseHeader(event, 'cache-control', 'no-store')
  const { profile, sql } = await requireCustomerProfile(event)
  const [addresses, marketingConsent] = await Promise.all([
    createPostgresCustomerProfileRepository(sql).listAddresses(profile.tenantId, profile.id),
    profileMarketingConsent(createPostgresMarketingConsentRepository(sql), {
      tenantId: profile.tenantId,
      profile,
    }),
  ])
  return {
    email: profile.emailNormalised,
    name: profile.name,
    phone: profile.phone,
    addresses,
    marketingConsent,
    marketingConsentVersion: MARKETING_CONSENT_TEXT_VERSION,
  }
})
