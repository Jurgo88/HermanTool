// D-78: how a CatalogImage leaves the server — its same-origin URL, never
// the object key's bucket or a presigned URL.
import { catalogImageUrl, type CatalogImage } from '../contexts/catalog'

export interface CatalogImageView {
  id: string
  url: string
  position: number
  byteSize: number
}

export function toCatalogImageView(image: CatalogImage): CatalogImageView {
  return {
    id: image.id,
    url: catalogImageUrl(image.objectKey),
    position: image.position ?? 0,
    byteSize: image.byteSize ?? 0,
  }
}

// The URLs of an AssetType's confirmed images, primary first.
export function catalogImageUrls(imageKeys: readonly string[]): string[] {
  return imageKeys.map(catalogImageUrl)
}

export function primaryCatalogImageUrl(imageKeys: readonly string[]): string | null {
  return imageKeys[0] ? catalogImageUrl(imageKeys[0]) : null
}
