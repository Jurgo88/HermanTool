import * as Sentry from '@sentry/nuxt'
import { eraseExpiredCustomers } from '../../../contexts/customer-identity-compliance'
import { createPostgresHandoverPossessionRepository } from '../../../contexts/handover-possession'
import { createPostgresNotificationRepository } from '../../../contexts/notification'
import { createCustomerIdentityComplianceDeps } from '../../../utils/customer-identity-compliance-deps'
import { requireInternalJobSecret } from '../../../utils/internal-job-session'
import { runScheduledJob } from '../../../utils/job-run-ledger'
import { getSeededTenantId } from '../../../utils/tenant'

// P7, D-69, IR-07 (#75): the daily erasure of Customer records whose
// RetentionDeadline has passed — 3 years after Settlement, or after
// creation for a Customer who never settled. Called by GitHub Actions
// (.github/workflows/erase-expired-customers.yml), never by a human, the
// same pattern as erase-expired-evidence.post.ts (FR-16, W10): gated by
// requireInternalJobSecret, recorded in the D-41 job-run ledger, watched
// by a Sentry monitor (D-29) as the second signal.
//
// This route composes three contexts' published interfaces (D-02): the
// erasure itself is Customer Identity & Compliance's; whether the
// Customer still holds an Asset is Handover & Possession's; the
// dispatch addresses are Notification's.
export default defineEventHandler(async (event) => {
  requireInternalJobSecret(event)

  const { repo, sql, close } = createCustomerIdentityComplianceDeps(event)
  const handoverRepo = createPostgresHandoverPossessionRepository(sql)
  const notificationRepo = createPostgresNotificationRepository(sql)
  try {
    const tenantId = await getSeededTenantId(sql)
    return await Sentry.withMonitor(
      'customer-erasure',
      () =>
        runScheduledJob(sql, { tenantId, jobName: 'customer_erasure' }, async () => {
          const now = new Date()
          const { erased, heldCustomerIds } = await eraseExpiredCustomers(repo, {
            tenantId,
            now,
            hasUnresolvedPossession: (customerId) =>
              handoverRepo.hasUnresolvedPossessionForCustomer(tenantId, customerId),
            eraseNotificationRecipients: async (customerId) => {
              await notificationRepo.eraseRecipientAddressesForCustomer(tenantId, customerId, now)
            },
          })
          return {
            processedCount: erased.length,
            result: {
              erasedCount: erased.length,
              customerIds: erased.map((customer) => customer.id),
              heldCustomerIds,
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
    await close()
  }
})
