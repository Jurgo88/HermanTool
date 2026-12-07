import { z } from 'zod'
import { setAssetTypeHourlyRate } from '../../../../contexts/catalog'
import {
  createCatalogDeps,
  getAssetTypeIdParam,
  translateCatalogError,
} from '../../../../utils/catalog-deps'
import { requireOperator } from '../../../../utils/operator-session'

// D-67 (#287): the AssetType's hourly rate, set or cleared (null) from
// admin. Its own endpoint because the partial PATCH cannot clear a value.
const bodySchema = z.object({
  hourlyRate: z
    .object({
      amount: z.number().int().positive(),
      currency: z.literal('EUR'),
    })
    .nullable(),
})

export default defineEventHandler(async (event) => {
  const operator = await requireOperator(event)
  const assetTypeId = getAssetTypeIdParam(event)
  const { hourlyRate } = await readValidatedBody(event, bodySchema.parse)
  const { repo, close } = createCatalogDeps(event)

  try {
    return await setAssetTypeHourlyRate(repo, {
      tenantId: operator.tenantId,
      assetTypeId,
      operatorId: operator.id,
      hourlyRate,
    })
  } catch (err) {
    translateCatalogError(err)
  } finally {
    await close()
  }
})
