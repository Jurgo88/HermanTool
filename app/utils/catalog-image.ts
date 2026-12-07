// D-78: the browser half of the catalog image pipeline. Fits a photograph
// into an 800×800 square on white, the same output the former
// `pnpm catalog:images` produced, so the S-01 grid lines up. WebP when the
// browser can encode it, JPEG otherwise (Safari's canvas).

export const CATALOG_IMAGE_SIZE = 800
export const MAX_CATALOG_IMAGES = 8

export type CatalogImageContentType = 'image/webp' | 'image/jpeg'

export class CatalogImageUnreadableError extends Error {
  constructor() {
    super('The file could not be decoded as an image.')
    this.name = 'CatalogImageUnreadableError'
  }
}

// Where the photograph lands inside the square: scaled to fit, centred.
export function fitRect(width: number, height: number, size = CATALOG_IMAGE_SIZE) {
  const scale = Math.min(size / width, size / height)
  const w = Math.round(width * scale)
  const h = Math.round(height * scale)
  return { x: Math.round((size - w) / 2), y: Math.round((size - h) / 2), width: w, height: h }
}

function toBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality))
}

export async function fitCatalogImage(file: Blob): Promise<{ blob: Blob; contentType: CatalogImageContentType }> {
  let bitmap: ImageBitmap
  try {
    // EXIF orientation is applied by default ('from-image').
    bitmap = await createImageBitmap(file)
  } catch {
    throw new CatalogImageUnreadableError()
  }

  const canvas = document.createElement('canvas')
  canvas.width = CATALOG_IMAGE_SIZE
  canvas.height = CATALOG_IMAGE_SIZE
  const context = canvas.getContext('2d')
  if (!context) throw new CatalogImageUnreadableError()
  context.fillStyle = '#ffffff'
  context.fillRect(0, 0, CATALOG_IMAGE_SIZE, CATALOG_IMAGE_SIZE)
  context.imageSmoothingQuality = 'high'
  const rect = fitRect(bitmap.width, bitmap.height)
  context.drawImage(bitmap, rect.x, rect.y, rect.width, rect.height)
  bitmap.close()

  const webp = await toBlob(canvas, 'image/webp', 0.8)
  // A browser that cannot encode WebP hands back a PNG instead.
  if (webp && webp.type === 'image/webp') return { blob: webp, contentType: 'image/webp' }
  const jpeg = await toBlob(canvas, 'image/jpeg', 0.85)
  if (!jpeg) throw new CatalogImageUnreadableError()
  return { blob: jpeg, contentType: 'image/jpeg' }
}
