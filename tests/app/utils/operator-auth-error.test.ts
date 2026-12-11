import { describe, expect, it } from 'vitest'
import { isSignInExpired, reauthMode, reauthOutcome } from '../../../app/utils/operator-auth-error'

// h3's error shape as $fetch surfaces it (#176): the code sits one level down.
const fetchError = (statusCode: number, code?: string) => ({
  statusCode,
  data: code ? { statusCode, data: { code } } : { statusCode },
})

describe('isSignInExpired (#313, D-50)', () => {
  it('treats a 401 without a domain code as an ended sign-in', () => {
    expect(isSignInExpired(fetchError(401))).toBe(true)
  })

  it('leaves a wrong PIN — also a 401 — to its own message', () => {
    expect(isSignInExpired(fetchError(401, 'InvalidPinError'))).toBe(false)
  })

  it('ignores every other failure', () => {
    expect(isSignInExpired(fetchError(403))).toBe(false)
    expect(isSignInExpired(fetchError(500))).toBe(false)
    expect(isSignInExpired(new Error('network'))).toBe(false)
    expect(isSignInExpired(null)).toBe(false)
  })
})

describe('reauthMode (#313, S-23)', () => {
  const idle = { server: false, hydrating: false, navigating: false }

  it('prompts over the page mid-task', () => {
    expect(reauthMode(idle)).toBe('prompt')
  })

  it('redirects while there is no work on the page yet', () => {
    expect(reauthMode({ ...idle, server: true })).toBe('redirect')
    expect(reauthMode({ ...idle, hydrating: true })).toBe('redirect')
    expect(reauthMode({ ...idle, navigating: true })).toBe('redirect')
  })
})

describe('reauthOutcome (#313, FR-34, D-16)', () => {
  it('keeps the page when the same Operator signs in again', () => {
    expect(reauthOutcome('op-1', 'op-1')).toBe('same')
  })

  it('reloads for a different Operator, so nothing is attributed to the wrong person', () => {
    expect(reauthOutcome('op-1', 'op-2')).toBe('other')
  })

  it('reloads when the page never knew its Operator', () => {
    expect(reauthOutcome(null, 'op-1')).toBe('other')
  })
})
