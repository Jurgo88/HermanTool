import { listProfileReservationGroups } from '../../utils/customer-profile-links'
import { requireCustomerProfile } from '../../utils/customer-session'

// D-82 "Moje rezervácie": the ReservationGroups linked to the signed-in
// CustomerProfile whose Customer record still exists (D-69). Read-only;
// the physical side is derived (FR-28). Never cached: personal data.
export default defineEventHandler(async (event) => {
  setResponseHeader(event, 'cache-control', 'no-store')
  const { profile, sql } = await requireCustomerProfile(event)
  return listProfileReservationGroups(sql, { tenantId: profile.tenantId, profileId: profile.id })
})
