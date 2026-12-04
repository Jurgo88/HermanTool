import * as Sentry from '@sentry/nuxt'
import {
  createPostgresMarketingConsentRepository,
  eraseExpiredCustomers,
  eraseWithdrawnMarketingConsents,
} from '../../../contexts/customer-identity-compliance'
import { eraseConditionReportPhotosForCustomer } from '../../../contexts/handover-possession'
import { createPostgresLogisticsDeliveryRepository } from '../../../contexts/logistics-delivery'
import { createPostgresNotificationRepository } from '../../../contexts/notification'
import { createCustomerIdentityComplianceDeps } from '../../../utils/customer-identity-compliance-deps'
import { createHandoverPossessionDeps } from '../../../utils/handover-possession-deps'
import { requireInternalJobSecret } from '../../../utils/internal-job-session'
import { runScheduledJob } from '../../../utils/job-run-ledger'
import { getSeededTenantId } from '../../../utils/tenant'

// P7, D-69, D-72, IR-07 (#75, #262): the daily erasure on the Customer's
// retention clock — 3 years after Settlement, after a declaration of loss
// (D-72), or after creation for a Customer who never settled. Called by
// GitHub Actions (.github/workflows/erase-expired-customers.yml), never by
// a human, the same pattern as erase-expired-evidence.post.ts (FR-16,
// W10): gated by requireInternalJobSecret, recorded in the D-41 job-run
// ledger, watched by a Sentry monitor (D-29) as the second signal.
//
// One pass per expired Customer, dependents first: the ConditionReport
// photographs in R2 and whether the Customer still holds an Asset
// (Handover & Possession), the Delivery address (Logistics & Delivery),
// the dispatch addresses (Notification), then the Customer row itself
// (Customer Identity & Compliance). A second pass erases marketing-consent
// records 3 years after withdrawal, a clock of their own. This route
// composes the contexts' published interfaces (D-02).
export default defineEventHandler(async (event) => {
  requireInternalJobSecret(event)

  const { repo, sql, close } = createCustomerIdentityComplianceDeps(event)
  const handover = createHandoverPossessionDeps(event)
  const deliveryRepo = createPostgresLogisticsDeliveryRepository(sql)
  const notificationRepo = createPostgresNotificationRepository(sql)
  const marketingRepo = createPostgresMarketingConsentRepository(sql)
  try {
    const tenantId = await getSeededTenantId(sql)
    return await Sentry.withMonitor(
      'customer-erasure',
      () =>
        runScheduledJob(sql, { tenantId, jobName: 'customer_erasure' }, async () => {
          const now = new Date()
          let conditionReportCount = 0
          let deliveryLegCount = 0
          const { erased, heldCustomerIds } = await eraseExpiredCustomers(repo, {
            tenantId,
            now,
            hasUnresolvedPossession: (customerId) =>
              handover.repo.hasUnresolvedPossessionForCustomer(tenantId, customerId),
            eraseConditionReportPhotos: async (customerId) => {
              const reports = await eraseConditionReportPhotosForCustomer(
                { repo: handover.repo, gateway: handover.conditionsGateway },
                { tenantId, customerId, now },
              )
              conditionReportCount += reports.length
            },
            eraseDeliveryAddresses: async (reservationGroupId) => {
              deliveryLegCount += await deliveryRepo.eraseAddressesForGroup(
                tenantId,
                reservationGroupId,
                now,
              )
            },
            eraseNotificationRecipients: async (customerId) => {
              await notificationRepo.eraseRecipientAddressesForCustomer(tenantId, customerId, now)
            },
          })
          const marketingContactCount = await eraseWithdrawnMarketingConsents(marketingRepo, {
            tenantId,
            now,
          })
          return {
            processedCount: erased.length + marketingContactCount,
            result: {
              erasedCount: erased.length,
              customerIds: erased.map((customer) => customer.id),
              heldCustomerIds,
              conditionReportCount,
              deliveryLegCount,
              marketingContactCount,
            },
          }
        }),
      {
        schedule: { type: 'crontab', value: '15 3 * * *' },
        timezone: 'UTC',
        checkinMargin: 5,
        maxRuntime: 10,
      },
    )
  } finally {
    await Promise.all([close(), handover.close()])
  }
})
