// S-23, #313: what a 401 from an Operator API call means, and what to do.
// Pure, so the rules are tested without a browser.
import { getErrorCode } from './error-code'

// verifyOperatorPin's wrong-PIN rejection and requireOperator's expired
// sign-in are both a 401 — indistinguishable without the code (D-50). Only
// the one without InvalidPinError is a sign-in that has ended.
export function isSignInExpired(err: unknown): boolean {
  const statusCode = (err as { statusCode?: number })?.statusCode
  return statusCode === 401 && getErrorCode(err) !== 'InvalidPinError'
}

// A redirect costs nothing while there is no work on the page yet: the
// first render (server or hydration) and a navigation still loading the
// next page. Anything else is mid-task — ask for the password in place.
export function reauthMode(context: {
  server: boolean
  hydrating: boolean
  navigating: boolean
}): 'redirect' | 'prompt' {
  return context.server || context.hydrating || context.navigating ? 'redirect' : 'prompt'
}

// FR-34/D-16: the page was built for one Operator. Someone else signing in
// through the prompt gets a fresh page, so nothing is attributed to the
// wrong person. An unknown expected Operator is treated the same way.
export function reauthOutcome(
  expectedOperatorId: string | null,
  signedInOperatorId: string,
): 'same' | 'other' {
  return expectedOperatorId !== null && expectedOperatorId === signedInOperatorId ? 'same' : 'other'
}
