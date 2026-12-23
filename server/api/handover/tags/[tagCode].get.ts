import { getRouterParam } from 'h3'
import { lookUpAssetTag } from '../../../contexts/handover-possession'
import {
  createHandoverPossessionDeps,
  translateHandoverPossessionError,
} from '../../../utils/handover-possession-deps'
import { requireOperator } from '../../../utils/operator-session'

// S-10, FR-18 (#381): what a scanned or typed tag names, before the
// HandoverOut is attempted. Read-only, Operator-authenticated, Tenant-scoped
// (FR-33). An unbound code answers 404 like the scan route does.
export default defineEventHandler(async (event) => {
  const operator = await requireOperator(event)
  const tagCode = (getRouterParam(event, 'tagCode') ?? '').trim()
  if (!tagCode) throw createError({ statusCode: 400, statusMessage: 'Invalid tag code.' })
  const { assetRegistryRepo, close } = createHandoverPossessionDeps(event)

  try {
    const asset = await lookUpAssetTag(assetRegistryRepo, { tenantId: operator.tenantId, tagCode })
    return { asset: { id: asset.id, assetTypeId: asset.assetTypeId, status: asset.status } }
  } catch (err) {
    translateHandoverPossessionError(err)
  } finally {
    await close()
  }
})
