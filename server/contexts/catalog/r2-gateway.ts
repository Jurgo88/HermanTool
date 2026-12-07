// The storage anti-corruption layer for catalog images (D-78: the
// `catalog-images` bucket, separate from `evidence` and `conditions`,
// D-27). The ONLY file in Catalog allowed to import the AWS S3 SDK.
// Same shape as the other two contexts' gateways (D-02: each context owns
// its own ACL to its own data, even when the pattern is identical), plus
// a read for the same-origin serving route and a put for the one-off
// migration of the shipped files.
import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  NoSuchKey,
  NotFound,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3'
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'

// Exported so the pending sweep uses the presigned URL's own lifetime as
// its cutoff, never a second copy of the value.
export const CATALOG_IMAGE_UPLOAD_URL_TTL_SECONDS = 5 * 60

export interface CatalogImageObjectStat {
  exists: boolean
  contentLength: number | null
}

export interface CatalogImageObject {
  body: ReadableStream<Uint8Array>
  contentType: string
  contentLength: number | null
  etag: string | null
}

export interface CatalogImageStorageGateway {
  generateUploadUrl(objectKey: string, contentType: string): Promise<{ uploadUrl: string; expiresAt: Date }>
  // D-40: the confirmation primitive. contentLength is null when the
  // object does not exist; never guessed.
  statObject(objectKey: string): Promise<CatalogImageObjectStat>
  // null when the object does not exist.
  getObject(objectKey: string): Promise<CatalogImageObject | null>
  putObject(objectKey: string, body: Uint8Array, contentType: string): Promise<void>
  deleteObject(objectKey: string): Promise<void>
}

export function createR2CatalogImageGateway(params: {
  accessKeyId: string
  secretAccessKey: string
  endpoint: string
  bucket: string
}): CatalogImageStorageGateway {
  const { accessKeyId, secretAccessKey, endpoint, bucket } = params
  const client = new S3Client({
    region: 'auto',
    endpoint,
    credentials: { accessKeyId, secretAccessKey },
    // Since SDK 3.729 a presigned PUT signs a CRC32 checksum of an empty
    // body by default, so the browser's real upload fails. R2 needs no
    // checksum unless the operation requires one.
    requestChecksumCalculation: 'WHEN_REQUIRED',
    responseChecksumValidation: 'WHEN_REQUIRED',
  })

  return {
    async generateUploadUrl(objectKey, contentType) {
      const command = new PutObjectCommand({ Bucket: bucket, Key: objectKey, ContentType: contentType })
      const uploadUrl = await getSignedUrl(client, command, { expiresIn: CATALOG_IMAGE_UPLOAD_URL_TTL_SECONDS })
      return { uploadUrl, expiresAt: new Date(Date.now() + CATALOG_IMAGE_UPLOAD_URL_TTL_SECONDS * 1000) }
    },

    async statObject(objectKey) {
      try {
        const result = await client.send(new HeadObjectCommand({ Bucket: bucket, Key: objectKey }))
        return { exists: true, contentLength: result.ContentLength ?? null }
      } catch (err) {
        // NotFound is the one expected outcome of "the upload never
        // happened" (D-40); anything else is a real error.
        if (err instanceof NotFound) return { exists: false, contentLength: null }
        throw err
      }
    },

    async getObject(objectKey) {
      try {
        const result = await client.send(new GetObjectCommand({ Bucket: bucket, Key: objectKey }))
        if (!result.Body) return null
        return {
          body: result.Body.transformToWebStream() as ReadableStream<Uint8Array>,
          contentType: result.ContentType ?? 'application/octet-stream',
          contentLength: result.ContentLength ?? null,
          etag: result.ETag ?? null,
        }
      } catch (err) {
        if (err instanceof NoSuchKey || err instanceof NotFound) return null
        throw err
      }
    },

    async putObject(objectKey, body, contentType) {
      await client.send(new PutObjectCommand({ Bucket: bucket, Key: objectKey, Body: body, ContentType: contentType }))
    },

    async deleteObject(objectKey) {
      await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: objectKey }))
    },
  }
}
