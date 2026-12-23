// D-27, D-96 (#379): the R2 gateways' S3 clients read small, non-streamed
// response bodies (an empty HEAD, an XML error) through this instead of the
// SDK's own collector. On Workers the SDK's browser collector does not
// recognise the body a HEAD returns there — neither its Blob nor its
// ReadableStream check matches — and calls getReader() on it, so confirming
// a photo that WAS stored failed with "getReader is not a function". This
// reads whatever shape arrives: nothing, a Blob/Response-like, a web
// ReadableStream, or a Node stream (async iterable), on both runtimes.
export async function collectResponseBody(body: unknown): Promise<Uint8Array> {
  if (body === null || body === undefined) return new Uint8Array(0)
  if (body instanceof Uint8Array) return body

  const candidate = body as {
    arrayBuffer?: () => Promise<ArrayBuffer>
    getReader?: () => ReadableStreamDefaultReader<Uint8Array>
    [Symbol.asyncIterator]?: () => AsyncIterator<Uint8Array | string>
  }

  if (typeof candidate.arrayBuffer === 'function') {
    return new Uint8Array(await candidate.arrayBuffer())
  }

  const chunks: Uint8Array[] = []
  if (typeof candidate.getReader === 'function') {
    const reader = candidate.getReader()
    for (;;) {
      const { done, value } = await reader.read()
      if (value) chunks.push(value)
      if (done) break
    }
  } else if (typeof candidate[Symbol.asyncIterator] === 'function') {
    for await (const chunk of body as AsyncIterable<Uint8Array | string>) {
      chunks.push(typeof chunk === 'string' ? new TextEncoder().encode(chunk) : chunk)
    }
  } else {
    throw new TypeError('Unsupported response body')
  }

  const out = new Uint8Array(chunks.reduce((sum, c) => sum + c.length, 0))
  let offset = 0
  for (const c of chunks) {
    out.set(c, offset)
    offset += c.length
  }
  return out
}
