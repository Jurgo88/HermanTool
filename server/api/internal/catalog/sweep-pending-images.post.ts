import { sweepPendingCatalogImages } from '../../../contexts/catalog'
import { createCatalogImageDeps } from '../../../utils/catalog-deps'
import { requireInternalJobSecret } from '../../../utils/internal-job-session'
import { runScheduledJob } from '../../../utils/job-run-ledger'
import { getSeededTenantId } from '../../../utils/tenant'

// D-78: called on a schedule by GitHub Actions
// (.github/workflows/sweep-pending-catalog-images.yml), never by a human.
// Same shape as ../handover-possession/sweep-unconfirmed-condition-reports.post.ts.
export default defineEventHandler(async (event) => {
  requireInternalJobSecret(event)

  const { imageRepo, imageGateway, sql } = createCatalogImageDeps(event)
  const tenantId = await getSeededTenantId(sql)
  return await runScheduledJob(sql, { tenantId, jobName: 'pending_catalog_image_sweep' }, async () => {
    const result = await sweepPendingCatalogImages(imageRepo, imageGateway, { tenantId })
    return { processedCount: result.confirmedCount + result.removedCount, result }
  })
})
