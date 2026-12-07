// D-78: checks the R2 credentials in .env against the catalog-images bucket.
// PUT, HEAD, DELETE one tiny object; never prints a key.
//
//   node scripts/r2-healthcheck.mjs
import { readFileSync } from 'node:fs'
import { DeleteObjectCommand, HeadObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3'

const env = Object.fromEntries(
  readFileSync('.env', 'utf8')
    .split(/\r?\n/)
    .filter((line) => line.startsWith('NUXT_R2_'))
    .map((line) => {
      const i = line.indexOf('=')
      return [line.slice(0, i), line.slice(i + 1).trim().replace(/^["']|["']$/g, '')]
    }),
)

const Bucket = env.NUXT_R2_BUCKET_CATALOG_IMAGES
const Key = '_healthcheck/ping.txt'
const client = new S3Client({
  region: 'auto',
  endpoint: env.NUXT_R2_ENDPOINT,
  credentials: { accessKeyId: env.NUXT_R2_ACCESS_KEY_ID, secretAccessKey: env.NUXT_R2_SECRET_ACCESS_KEY },
})

try {
  await client.send(new PutObjectCommand({ Bucket, Key, Body: 'ok', ContentType: 'text/plain' }))
  console.log('PUT    ok')
  const head = await client.send(new HeadObjectCommand({ Bucket, Key }))
  console.log(`HEAD   ok (${head.ContentLength} B)`)
  await client.send(new DeleteObjectCommand({ Bucket, Key }))
  console.log('DELETE ok')
  console.log(`R2 bucket "${Bucket}" is reachable with these credentials.`)
} catch (err) {
  console.error('FAIL', err.name, err.$metadata?.httpStatusCode ?? '', err.message)
  process.exitCode = 1
}
