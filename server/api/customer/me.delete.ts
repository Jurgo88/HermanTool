import {
  createPostgresCustomerProfileRepository,
  createPostgresMarketingConsentRepository,
  setProfileMarketingConsent,
} from '../../contexts/customer-identity-compliance'
import { MARKETING_CONSENT_TEXT_VERSION } from '#shared/marketing-consent'
import {
  deleteCustomerAuthIdentity,
  requireCustomerProfile,
  signOutCustomer,
} from '../../utils/customer-session'

// D-82 "Zmazať profil": marketing consent withdrawn (recorded, #216), the
// profile and its addresses deleted, the links on ReservationGroups
// cleared (on delete set null), the auth identity deleted, the browser
// signed out. The per-group Customer records stay on D-69's clock.
export default defineEventHandler(async (event) => {
  const { profile, sql } = await requireCustomerProfile(event)
  await setProfileMarketingConsent(createPostgresMarketingConsentRepository(sql), {
    tenantId: profile.tenantId,
    profile,
    granted: false,
    shownVersion: undefined,
    currentVersion: MARKETING_CONSENT_TEXT_VERSION,
  })
  await createPostgresCustomerProfileRepository(sql).delete(profile.tenantId, profile.id)
  await signOutCustomer(event)
  await deleteCustomerAuthIdentity(event, profile.authIdentityId)
  return { deleted: true }
})
