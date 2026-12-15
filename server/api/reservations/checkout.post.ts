import {
  IntraDayPeriodNotBookableError,
  checkoutReservationGroup,
} from '../../contexts/availability-reservation'
import {
  assertOnSiteGroupLimitForContact,
  createCustomer,
  createPostgresMarketingConsentRepository,
  recordCheckoutMarketingConsent,
  CustomerIdentityComplianceError,
} from '../../contexts/customer-identity-compliance'
import {
  createAvailabilityReservationDeps,
  translateAvailabilityReservationError,
} from '../../utils/availability-reservation-deps'
import { checkoutReservationGroupBodySchema } from '../../utils/availability-reservation-validation'
import { issueCheckoutGroupCookie } from '../../utils/checkout-session'
import {
  createCustomerIdentityComplianceDeps,
  translateCustomerIdentityComplianceError,
} from '../../utils/customer-identity-compliance-deps'
import { MARKETING_CONSENT_TEXT_VERSION } from '#shared/marketing-consent'
import { linkGroupToProfile } from '../../utils/customer-profile-links'
import { findCustomerProfile } from '../../utils/customer-session'
import {
  LogisticsDeliveryError,
  assertDeliveryTimesChosen,
  createPostgresLogisticsDeliveryRepository,
  quoteDeliveryRequests,
  recordDeliveries,
} from '../../contexts/logistics-delivery'
import { listActiveOnSiteContacts } from '../../utils/on-site-payment'
import { deliverySettingsOf, getTenantSettings } from '../../utils/tenant-settings'
import { assertIntraDayLinesBookable } from '../../utils/intra-day-requests'
import { getSeededTenantId } from '../../utils/tenant'
import {
  createDeliveryDistanceGateway,
  translateLogisticsDeliveryError,
} from '../../utils/logistics-delivery-deps'
import { createCatalogDeps } from '../../utils/catalog-deps'
import { assertOnlinePaymentEnabled } from '../../utils/online-payment'

// W1, FR-06, D-14: entry point of the checkout flow — public, no
// Operator session; a Customer may be signed in to an optional
// CustomerProfile (D-82), which only links the group. Issues the
// httpOnly cookie (server/utils/checkout-session.ts) that scopes the
// rest of this browser's pre-payment flow (accept-terms,
// checkout-session) to the ReservationGroup just created.
//
// Composes Availability & Reservation and Customer Identity & Compliance
// at this route only — neither context imports the other (D-02). D-14's
// "the Visitor becomes a Customer" happens here because checkout
// commitment is the earliest point (and, per D-23, the only guaranteed
// one) the platform has an address to reach the Customer at.
//
// Not wrapped in one cross-context transaction: if createCustomer fails
// after checkoutReservationGroup succeeds (e.g. a malformed email slips
// past validation), the Pending hold is left in place rather than rolled
// back — it releases itself via the ordinary D-25/FR-08 expiry sweep,
// the same outcome as any other abandoned checkout (P1: the record
// diverges, the product corrects it, no saga machinery for a pilot at
// NFR-04's scale).
export default defineEventHandler(async (event) => {
  const body = await readValidatedBody(event, checkoutReservationGroupBodySchema.parse)
  // D-73: while online payment is off, only on-site groups are created.
  if (body.paymentMethod === 'online') assertOnlinePaymentEnabled(event)
  const availability = createAvailabilityReservationDeps(event)
  const customerIdentity = createCustomerIdentityComplianceDeps(event)
  const catalog = createCatalogDeps(event)

  try {
    const tenantId = await getSeededTenantId(availability.sql)
    // D-65, D-85: at most three active on-site groups per contact
    // (normalised e-mail or phone), checked before anything is held. FR-33: this Tenant only.
    if (body.paymentMethod === 'on_site') {
      assertOnSiteGroupLimitForContact(
        body.customer,
        await listActiveOnSiteContacts(availability.sql, tenantId),
      )
    }
    // D-74: the service is validated and priced from the road distance
    // BEFORE anything is held, afresh here (D-25: a quoted price the
    // browser saw is never trusted).
    const logistics = createPostgresLogisticsDeliveryRepository(availability.sql)
    const settings = await getTenantSettings(availability.sql, tenantId)
    // D-67, D-76: an hourly line is checked before anything is held — inside
    // opening hours, at least the minimum, not begun, on site, no Delivery.
    const intraDayPolicy = assertIntraDayLinesBookable({
      periods: body.lines.map((line) => line.period),
      settings,
      deliveryLegs: body.deliveries.length,
      paymentMethod: body.paymentMethod,
    })
    // D-75: each leg names its requested time.
    assertDeliveryTimesChosen(body.deliveries)
    const { quoted: quotedDeliveries } = await quoteDeliveryRequests({
      settings: deliverySettingsOf(settings),
      requests: body.deliveries,
      gateway: body.deliveries.length > 0 ? createDeliveryDistanceGateway(event) : null,
    })

    // D-63 (#238): each line records the day rate in force now, so S-25's
    // revenue split survives a later change of rates (OQ #29). Read from
    // Catalog here, at the root (D-02); A&R only stores it.
    const assetTypeIds = [...new Set(body.lines.map((line) => line.assetTypeId))]
    const assetTypes = new Map(
      await Promise.all(
        assetTypeIds.map(
          async (id) => [id, await catalog.repo.getAssetType(tenantId, id)] as const,
        ),
      ),
    )
    const dayRates = new Map([...assetTypes].map(([id, assetType]) => [id, assetType?.dayRate]))
    // D-67: only an AssetType with an hourly rate is rented by the hour.
    for (const line of body.lines) {
      if (line.period.startMinute !== undefined && !assetTypes.get(line.assetTypeId)?.hourlyRate) {
        throw new IntraDayPeriodNotBookableError('not_offered')
      }
    }

    const { group, reservations } = await checkoutReservationGroup(availability.repo, {
      tenantId,
      lines: body.lines.map((line) => ({ ...line, dayRate: dayRates.get(line.assetTypeId) })),
      paymentMethod: body.paymentMethod,
      ...(intraDayPolicy ? { intraDay: { bufferMinutes: intraDayPolicy.bufferMinutes } } : {}),
    })
    const customer = await createCustomer(customerIdentity.repo, {
      tenantId,
      reservationGroupId: group.id,
      ...body.customer,
    })

    await recordDeliveries(logistics, {
      tenantId,
      reservationGroupId: group.id,
      quoted: quotedDeliveries,
    })

    // D-82: a checkout while signed in joins the person's CustomerProfile.
    // Guest checkout is unchanged; a sign-in that cannot be resolved never
    // fails the checkout — the group simply stays unlinked.
    const signedIn = await findCustomerProfile(event).catch(() => null)
    if (signedIn) {
      await linkGroupToProfile(availability.sql, {
        tenantId,
        reservationGroupId: group.id,
        profileId: signedIn.profile.id,
      })
    }

    // #216: recorded with the Customer, only on an explicit yes, with the
    // version of the text shown — refused if the page showed another one.
    await recordCheckoutMarketingConsent(
      createPostgresMarketingConsentRepository(availability.sql),
      {
        tenantId,
        customerId: customer.id,
        email: body.customer.email,
        consent: body.marketingConsent,
        shownVersion: body.marketingConsentVersion,
        currentVersion: MARKETING_CONSENT_TEXT_VERSION,
      },
    )

    issueCheckoutGroupCookie(event, group.id)
    return { reservationGroupId: group.id, reservations, customer: { id: customer.id } }
  } catch (err) {
    if (err instanceof LogisticsDeliveryError) translateLogisticsDeliveryError(err)
    if (err instanceof CustomerIdentityComplianceError)
      translateCustomerIdentityComplianceError(err)
    translateAvailabilityReservationError(err)
  } finally {
    await Promise.all([availability.close(), customerIdentity.close(), catalog.close()])
  }
})
