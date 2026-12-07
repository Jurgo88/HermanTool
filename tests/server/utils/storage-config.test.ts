// D-27/D-40: missing R2 configuration refuses at the first storage call
// (the deps files turn the refusal into a coded 503), instead of the SDK's unhandled "No value provided
// for input HTTP label: Bucket".
import { describe, expect, it, vi } from 'vitest'
import { guardStorageGateway, missingStorageConfig } from '../../../server/utils/storage-config'

const full = { accessKeyId: 'id', secretAccessKey: 'secret', endpoint: 'https://r2', bucket: 'b' }

describe('storage configuration guard', () => {
  it('names what is missing', () => {
    expect(missingStorageConfig(full)).toEqual([])
    expect(missingStorageConfig({ ...full, bucket: '', accessKeyId: ' ' })).toEqual([
      'accessKeyId',
      'bucket',
    ])
  })

  it('passes a configured gateway through untouched', () => {
    const gateway = { generateUploadUrl: vi.fn() }
    expect(
      guardStorageGateway(gateway, full, () => {
        throw new Error()
      }),
    ).toBe(gateway)
  })

  it('refuses every call, naming what is missing', async () => {
    const generateUploadUrl = vi.fn()
    const refuse = (missing: string[]): never => {
      throw new Error(`missing: ${missing.join(',')}`)
    }
    const guarded = guardStorageGateway({ generateUploadUrl }, { ...full, bucket: '' }, refuse)
    expect(() => guarded.generateUploadUrl('key', 'image/jpeg')).toThrow('missing: bucket')
    expect(generateUploadUrl).not.toHaveBeenCalled()
  })
})
