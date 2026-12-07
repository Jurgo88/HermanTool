// Zod schemas for the Catalog admin surface's HTTP boundary (FR-37).
// Validation happens here, not in Vue components (D-25) — this module
// is imported only by server/api/catalog/* route handlers.
import { z } from 'zod'

// D-21: EUR only in the pilot — the currency travels on every amount as
// an invariant, not a convention, so a request naming any other
// currency is a validation error, not a silent coercion.
const monetaryAmountSchema = z.object({
  amount: z.number().int().nonnegative(),
  currency: z.literal('EUR'),
})

const idSchema = z.number().int().positive()

// D-54, D-55. Shape only; trimming, emptiness and cross-Tenant
// references are domain rules (./contexts/catalog/asset-type.ts).
const assetTypeContentSchema = z.object({
  powerSourceId: idSchema.nullable().optional(),
  useAreaIds: z.array(idSchema).optional(),
  specifications: z.array(z.object({ label: z.string(), value: z.string() })).optional(),
  includedContents: z.string().optional(),
  handlingNotice: z.string().optional(),
  principalIds: z.array(idSchema).optional(),
  // D-62: the whole set of CompatibleAssetTypes, from this side.
  compatibleIds: z.array(idSchema).optional(),
})

export const createAssetTypeBodySchema = assetTypeContentSchema.extend({
  name: z.string(),
  description: z.string(),
  dayRate: monetaryAmountSchema,
  depositAmount: monetaryAmountSchema,
})

export const updateAssetTypeBodySchema = assetTypeContentSchema.extend({
  name: z.string().optional(),
  description: z.string().optional(),
  dayRate: monetaryAmountSchema.optional(),
  depositAmount: monetaryAmountSchema.optional(),
})

export const classificationLabelBodySchema = z.object({
  label: z.string(),
})

export const classificationReorderBodySchema = z.object({
  sequence: z.array(idSchema),
})

// D-78: what the browser produced — WebP, or JPEG where it cannot encode WebP.
export const catalogImageUploadBodySchema = z.object({
  contentType: z.enum(['image/webp', 'image/jpeg']),
})

// D-78: a reorder names every confirmed CatalogImage of the AssetType.
export const catalogImageReorderBodySchema = z.object({
  catalogImageIds: z.array(z.string().uuid()),
})
