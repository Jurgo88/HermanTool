// Catalog [MVP] — owns AssetType: the bookable kind, name, description,
// day rate, deposit amount, publication status, and (D-54, D-55, D-56)
// its classification and presentation content. Part 1 §4 "Catalog";
// D-03 (Catalog kept separate from Asset Registry).
//
// Dependency direction (Part 1 §4 context map): Catalog is upstream of
// Availability & Reservation. It must never import from it — this file
// is the only surface other contexts may import from.
export type {
  AssetType,
  CatalogImage,
  CatalogImageStatus,
  ClassificationEntry,
  ClassificationKind,
  Specification,
} from './types'

// Error classes are exported as values (not `export type`) so callers
// can use `instanceof` — they are thrown, not just typed, by
// ./asset-type and ./classification.
export {
  CatalogError,
  AssetTypeNotFoundError,
  InvalidHourlyRateError,
  AssetTypeNameRequiredError,
  PowerSourceNotFoundError,
  UseAreaNotFoundError,
  ClassificationLabelRequiredError,
  ClassificationLabelTakenError,
  ClassificationInUseError,
  ClassificationSequenceMismatchError,
  InvalidSpecificationError,
  AccessoryChainError,
  AccessoryOfItselfError,
  CompatibleWithAccessoryError,
  CompatibleWithItselfError,
  CatalogImageNotFoundError,
  CatalogImageLimitReachedError,
  CatalogImageSequenceMismatchError,
} from './types'

export type {
  CatalogRepository,
  NewAssetType,
  AssetTypeUpdate,
  AssetTypeContent,
} from './repository'
export { createPostgresCatalogRepository } from './repository'

export {
  listAssetTypes,
  listPublishedAssetTypes,
  listBrowsableAssetTypes,
  getPublishedAssetType,
  listPublishedAccessoriesOf,
  listPublishedCompatibleOf,
  createAssetType,
  updateAssetType,
  publishAssetType,
  setAssetTypeHourlyRate,
  unpublishAssetType,
} from './asset-type'

export {
  listClassification,
  createClassificationEntry,
  renameClassificationEntry,
  reorderClassification,
  removeClassificationEntry,
} from './classification'

// D-78: Operator-uploaded catalog images.
export type { CatalogImageRepository, NewPendingCatalogImage } from './catalog-image-repository'
export { createPostgresCatalogImageRepository } from './catalog-image-repository'
export type { CatalogImageContentType } from './catalog-image'
export type { CatalogImageStorageGateway, CatalogImageObject, CatalogImageObjectStat } from './r2-gateway'
export { createR2CatalogImageGateway, CATALOG_IMAGE_UPLOAD_URL_TTL_SECONDS } from './r2-gateway'
export {
  MAX_CATALOG_IMAGES_PER_ASSET_TYPE,
  MAX_CATALOG_IMAGE_BYTES,
  CATALOG_IMAGE_CONTENT_TYPES,
  catalogImageObjectKey,
  catalogImageUrl,
  listCatalogImages,
  requestCatalogImageUpload,
  confirmCatalogImageUpload,
  removeCatalogImage,
  reorderCatalogImages,
  sweepPendingCatalogImages,
} from './catalog-image'
