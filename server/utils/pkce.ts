// D-82: the PKCE pair for Supabase Auth's e-mail link (RFC 7636, S256).
// Pure, so it is unit-tested without the Nuxt runtime.
import { createHash, randomBytes } from 'node:crypto'

export function createPkcePair(): { verifier: string; challenge: string } {
  const verifier = randomBytes(48).toString('base64url')
  const challenge = createHash('sha256').update(verifier).digest('base64url')
  return { verifier, challenge }
}
