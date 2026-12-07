// Domain types for Catalog [MVP] (Part 1 §4, §5; FR-01, FR-35, D-03, D-21).
// See ./index.ts for the context's boundary and citations.
import type { MonetaryAmount, TenantId } from '../_shared'

// AssetType (Part 1 §5) — the bookable kind, never an instance. Catalog
// does not own Assets and does not know how many exist (D-03).
//
// createdByOperatorId/updatedByOperatorId are nullable because the
// Catalog core migration shipped before D-22 existed — a pre-existing
// row can carry no attribution. Every write that goes through the admin
// surface (FR-37) requires a real operatorId; the domain layer enforces
// that, not the column (FR-34).
export interface AssetType {
  id: number
  tenantId: TenantId
  name: string
  description: string
  dayRate: MonetaryAmount
  depositAmount: MonetaryAmount
  // D-67: offered by the hour only when set. Null: day rental only. No
  // rate is ever invented (OQ #33); the Tenant sets it in admin.
  hourlyRate: MonetaryAmount | null
  published: boolean
  powerSourceId: number | null
  useAreaIds: number[]
  specifications: Specification[]
  includedContents: string
  handlingNotice: string
  // D-78: object keys of the confirmed CatalogImages, in position order;
  // the first is the primary image. Read-only here: images change only
  // through ./catalog-image.ts.
  imageKeys: string[]
  // D-57: the AssetTypes this one is an Accessory of. Non-empty means it
  // is an Accessory: never listed on its own, offered on its principals.
  principalIds: number[]
  // D-62: the AssetTypes linked to this one as compatible, from either
  // side of the symmetric link. A suggestion on S-02, never a rule.
  compatibleIds: number[]
  createdByOperatorId: string | null
  updatedByOperatorId: string | null
  updatedAt: Date
}

// D-55: presentation content only — no domain rule reads it.
export interface Specification {
  label: string
  value: string
}

// D-54: the two filter dimensions share a shape and their list
// maintenance; they differ in how an AssetType holds them (at most one
// PowerSource, any number of UseAreas), which lives on AssetType.
export type ClassificationKind = 'powerSource' | 'useArea'

export interface ClassificationEntry {
  id: number
  tenantId: TenantId
  kind: ClassificationKind
  label: string
  position: number
}

export class CatalogError extends Error {
  constructor(message: string) {
    super(message)
    this.name = new.target.name
  }
}

export class AssetTypeNotFoundError extends CatalogError {
  constructor(assetTypeId: number) {
    super(`AssetType ${assetTypeId} does not exist for this Tenant.`)
  }
}

// FR-01/W1: a Visitor and an Operator both distinguish AssetTypes by
// name, not by id — an unnamed AssetType cannot be created through the
// normal flow, even though the migration defaults the column to '' for
// safe backfill of any pre-existing stub rows.
export class AssetTypeNameRequiredError extends CatalogError {
  constructor() {
    super('AssetType requires a non-empty name.')
  }
}

export class PowerSourceNotFoundError extends CatalogError {
  constructor(powerSourceId: number) {
    super(`PowerSource ${powerSourceId} does not exist for this Tenant.`)
  }
}

export class UseAreaNotFoundError extends CatalogError {
  constructor(useAreaId: number) {
    super(`UseArea ${useAreaId} does not exist for this Tenant.`)
  }
}

export class ClassificationLabelRequiredError extends CatalogError {
  constructor() {
    super('A PowerSource or UseArea requires a non-empty label.')
  }
}

export class ClassificationLabelTakenError extends CatalogError {
  constructor(label: string) {
    super(`A PowerSource or UseArea labelled "${label}" already exists for this Tenant.`)
  }
}

// D-54: removal is refused while any AssetType still uses it — the
// Operator unassigns first, deliberately. Carries the names so the admin
// surface can say which AssetTypes are in the way.
export class ClassificationInUseError extends CatalogError {
  readonly assetTypeNames: string[]

  constructor(assetTypeNames: string[]) {
    super(`Still used by ${assetTypeNames.length} AssetType(s): ${assetTypeNames.join(', ')}.`)
    this.assetTypeNames = assetTypeNames
  }
}

// A reorder must name every entry of the list exactly once — a partial
// or duplicated order would leave positions ambiguous.
export class ClassificationSequenceMismatchError extends CatalogError {
  constructor() {
    super('A reorder must list every PowerSource or UseArea of the Tenant exactly once.')
  }
}

export class InvalidSpecificationError extends CatalogError {
  constructor() {
    super('Every specification needs a non-empty label and value.')
  }
}


// D-57 keeps Accessory one level deep: a principal is never itself an
// Accessory, and an Accessory has no Accessories of its own. Anything
// deeper would make the checkout rule recursive for no pilot need.
export class AccessoryChainError extends CatalogError {
  constructor(assetTypeId: number) {
    super(`AssetType ${assetTypeId} would make an Accessory chain; Accessories are one level deep.`)
  }
}

// D-62: a CompatibleAssetType is rentable on its own and listed in S-01;
// an Accessory is neither (D-57), so the two links never meet.
export class CompatibleWithAccessoryError extends CatalogError {
  constructor(assetTypeId: number) {
    super(`AssetType ${assetTypeId} is an Accessory and cannot take part in a compatibility link.`)
  }
}

export class CompatibleWithItselfError extends CatalogError {
  constructor(assetTypeId: number) {
    super(`AssetType ${assetTypeId} cannot be compatible with itself.`)
  }
}

export class AccessoryOfItselfError extends CatalogError {
  constructor(assetTypeId: number) {
    super(`AssetType ${assetTypeId} cannot be an Accessory of itself.`)
  }
}

// D-67: an hourly rate is a positive amount, in the day rate's currency.
export class InvalidHourlyRateError extends CatalogError {
  constructor() {
    super(
      "The hourly rate must be a positive whole amount in minor units, in the day rate's currency.",
    )
  }
}

// D-78: a photograph of an AssetType in the catalog-images bucket. Only a
// confirmed image has a position and is ever listed or served (D-40);
// position 0 is the primary image.
export type CatalogImageStatus = 'pending' | 'confirmed'

export interface CatalogImage {
  id: string
  tenantId: TenantId
  assetTypeId: number
  objectKey: string
  status: CatalogImageStatus
  position: number | null
  byteSize: number | null
  createdByOperatorId: string
  createdAt: Date
  confirmedAt: Date | null
}

export class CatalogImageNotFoundError extends CatalogError {
  constructor(catalogImageId: string) {
    super(`CatalogImage ${catalogImageId} does not exist for this AssetType.`)
  }
}

export class CatalogImageLimitReachedError extends CatalogError {
  readonly limit: number

  constructor(limit: number) {
    super(`An AssetType has at most ${limit} images.`)
    this.limit = limit
  }
}

// A reorder names every confirmed image of the AssetType exactly once,
// as for ClassificationSequenceMismatchError.
export class CatalogImageSequenceMismatchError extends CatalogError {
  constructor() {
    super('A reorder must list every image of the AssetType exactly once.')
  }
}
