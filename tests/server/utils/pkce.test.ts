import { createHash } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { createPkcePair } from '../../../server/utils/pkce'

// D-82: the PKCE pair for Supabase Auth's e-mail link (RFC 7636, S256).
describe('createPkcePair (D-82)', () => {
  it('derives the challenge as the base64url SHA-256 of the verifier', () => {
    const { verifier, challenge } = createPkcePair()
    expect(verifier).toMatch(/^[A-Za-z0-9_-]{43,128}$/)
    expect(challenge).toBe(createHash('sha256').update(verifier).digest('base64url'))
  })

  it('is fresh every time', () => {
    expect(createPkcePair().verifier).not.toBe(createPkcePair().verifier)
  })
})
