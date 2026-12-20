// D-40, D-96 (#373): every R2 gateway reads "the object is not there"
// the same way — the NotFound class (Node build), or the bare 404 the
// Workers build's SDK surfaces as an "Unknown" base exception — and
// nothing else. A 403 or 5xx must stay a real error, never "unconfirmed".
import { NotFound } from '@aws-sdk/client-s3'
import { describe, expect, it } from 'vitest'
import { isObjectMissingError as catalog } from '../../../../server/contexts/catalog/r2-gateway'
import { isObjectMissingError as evidence } from '../../../../server/contexts/customer-identity-compliance/r2-gateway'
import { isObjectMissingError as conditions } from '../../../../server/contexts/handover-possession/r2-gateway'

const workersHead404 = Object.assign(new Error('Unknown'), {
  name: 'Unknown',
  $fault: 'client',
  $metadata: { httpStatusCode: 404 },
})
const forbidden = Object.assign(new Error('Unknown'), { name: 'Unknown', $metadata: { httpStatusCode: 403 } })
const serverError = Object.assign(new Error('InternalError'), { name: 'InternalError', $metadata: { httpStatusCode: 500 } })

describe.each([
  ['catalog', catalog],
  ['customer-identity-compliance', evidence],
  ['handover-possession', conditions],
])('%s r2-gateway isObjectMissingError', (_, isObjectMissingError) => {
  it('reads the SDK NotFound class as missing', () => {
    expect(isObjectMissingError(new NotFound({ message: 'NotFound', $metadata: { httpStatusCode: 404 } }))).toBe(true)
  })

  it('reads the Workers build\'s bodiless HEAD 404 as missing', () => {
    expect(isObjectMissingError(workersHead404)).toBe(true)
  })

  it('keeps credentials, server and network failures as real errors', () => {
    expect(isObjectMissingError(forbidden)).toBe(false)
    expect(isObjectMissingError(serverError)).toBe(false)
    expect(isObjectMissingError(new TypeError('fetch failed'))).toBe(false)
    expect(isObjectMissingError(undefined)).toBe(false)
  })
})
