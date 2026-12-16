import { createAssetRegistryDeps } from '../../utils/asset-registry-deps'
import { summariseAssetTypeUnits } from '../../utils/asset-type-units'
import { requireOperator } from '../../utils/operator-session'

// Náradie list (D-88, D-87; #353): for each AssetType with a unit, how its
// units stand — the chips, filter counts and the "bez kusov" banner. An
// AssetType missing from the answer has no unit at all. Read-only, a
// low-frequency admin surface (A-09); this Tenant only (FR-33).
export default defineEventHandler(async (event) => {
  const operator = await requireOperator(event)
  const { repo, close } = createAssetRegistryDeps(event)

  try {
    const [tagged, pending] = await Promise.all([
      repo.listTaggedAssets(operator.tenantId),
      repo.listPendingActivation(operator.tenantId),
    ])
    const neverActivated = new Set(
      pending.filter((entry) => entry.neverActivated).map((entry) => entry.asset.id),
    )
    return summariseAssetTypeUnits(
      tagged.map(({ asset }) => ({
        assetId: asset.id,
        assetTypeId: asset.assetTypeId,
        status: asset.status,
      })),
      neverActivated,
    )
  } finally {
    await close()
  }
})
