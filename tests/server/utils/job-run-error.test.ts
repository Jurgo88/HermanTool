// D-41 (#373): a failed scheduled job records the HTTP status an SDK error carries.
import { describe, expect, it } from 'vitest'
import { describeJobError } from '../../../server/utils/job-run-ledger'

describe('describeJobError', () => {
  it('appends the HTTP status an SDK error carries', () => {
    const err = Object.assign(new Error('UnknownError'), { $metadata: { httpStatusCode: 403 } })
    expect(describeJobError(err)).toBe('UnknownError (HTTP 403)')
  })

  it('keeps a plain error as its message', () => {
    expect(describeJobError(new Error('boom'))).toBe('boom')
    expect(describeJobError('text')).toBe('text')
  })
})
