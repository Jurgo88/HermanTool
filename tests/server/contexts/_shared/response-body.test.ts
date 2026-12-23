// D-27, D-96 (#379): the R2 clients' body collector reads every body shape
// either runtime hands it — the Workers HEAD case being a Blob-like object the
// SDK's own collector does not recognise.
import { Readable } from 'node:stream'
import { describe, expect, it } from 'vitest'
import { collectResponseBody } from '../../../../server/contexts/_shared/response-body'

const bytes = (s: string) => new TextEncoder().encode(s)

describe('collectResponseBody', () => {
  it('reads an absent body as empty', async () => {
    expect(await collectResponseBody(null)).toEqual(new Uint8Array(0))
    expect(await collectResponseBody(undefined)).toEqual(new Uint8Array(0))
  })

  it('reads a Blob-like object that has no getReader (Workers HEAD)', async () => {
    const blobLike = { arrayBuffer: async () => bytes('').buffer }
    expect(await collectResponseBody(blobLike)).toEqual(new Uint8Array(0))
  })

  it('reads a web ReadableStream', async () => {
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(bytes('<Err'))
        controller.enqueue(bytes('or/>'))
        controller.close()
      },
    })
    expect(new TextDecoder().decode(await collectResponseBody(stream))).toBe('<Error/>')
  })

  it('reads a Node stream (the Node build)', async () => {
    const stream = Readable.from([Buffer.from('<Error'), Buffer.from('/>')])
    expect(new TextDecoder().decode(await collectResponseBody(stream))).toBe('<Error/>')
  })

  it('refuses a shape it cannot read rather than guessing', async () => {
    await expect(collectResponseBody({})).rejects.toThrow(TypeError)
  })
})
