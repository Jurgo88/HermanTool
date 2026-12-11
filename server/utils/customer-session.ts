// D-82: the Customer's own sign-in to their CustomerProfile — Supabase
// Auth's e-mail link with PKCE, driven from Nitro only (D-25, D-31): the
// browser never talks to Supabase Auth and never holds a token; they live
// in httpOnly cookies separate from the Operator's (operator-session.ts).
// Nuxt-runtime glue; the profile rules live in customer-profile.ts.
import { createError, deleteCookie, getCookie, setCookie, type H3Event } from 'h3'
import { useRuntimeConfig } from '#imports'
import {
  createPostgresCustomerProfileRepository,
  type CustomerProfile,
} from '../contexts/customer-identity-compliance'
import { createSupabaseJwksKeySet, verifyAccessTokenLocally } from './access-token-verification'
import { getSharedDatabaseClient } from './db'
import { getAppBaseUrl } from './payments-deps'
import { createPkcePair } from './pkce'
import { createSupabaseAuthClient } from './supabase'
import { getSeededTenantId } from './tenant'

const ACCESS_COOKIE = 'ht_customer_at'
const REFRESH_COOKIE = 'ht_customer_rt'
const PKCE_COOKIE = 'ht_customer_pkce'

// The browser keeps the sign-in for 30 days (like D-22's Operator cookie);
// Supabase Auth's refresh-token expiry and revocation decide validity.
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 30
// The e-mailed link must be opened in the same browser within 10 minutes.
const PKCE_MAX_AGE_SECONDS = 60 * 10

export const CUSTOMER_SIGN_IN_PATH = '/prihlasenie/overenie'

function cookieOptions(maxAge: number) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax' as const,
    path: '/',
    maxAge,
  }
}

function authConfig(event: H3Event) {
  const config = useRuntimeConfig(event)
  return {
    url: config.supabaseUrl,
    anonKey: config.supabaseAnonKey,
    serviceRoleKey: config.supabaseServiceRoleKey,
    databaseUrl: config.databaseUrl,
  }
}

export class CustomerSignInLinkInvalidError extends Error {
  constructor() {
    super('The sign-in link is invalid, used or expired, or was opened in another browser.')
    this.name = new.target.name
  }
}

// Asks Supabase Auth to e-mail the link. Creates the auth identity on the
// first request. The caller answers the same whatever happens, so the
// answer never tells whether the e-mail is known.
export async function requestCustomerSignInLink(event: H3Event, email: string): Promise<void> {
  const { url, anonKey } = authConfig(event)
  const { verifier, challenge } = createPkcePair()
  setCookie(event, PKCE_COOKIE, verifier, cookieOptions(PKCE_MAX_AGE_SECONDS))
  const redirectTo = `${getAppBaseUrl(event)}${CUSTOMER_SIGN_IN_PATH}`
  const response = await fetch(`${url}/auth/v1/otp?redirect_to=${encodeURIComponent(redirectTo)}`, {
    method: 'POST',
    headers: { apikey: anonKey, 'content-type': 'application/json' },
    body: JSON.stringify({
      email,
      create_user: true,
      code_challenge: challenge,
      code_challenge_method: 's256',
    }),
  })
  if (!response.ok && response.status !== 429) {
    // Not shown to the person (no enumeration, no server text, D-20);
    // logged for the Operator through Sentry.
    console.error(`Supabase Auth refused the sign-in link request: ${response.status}`)
  }
}

interface ExchangedSession {
  access_token: string
  refresh_token: string
  user: { id: string; email?: string }
}

// The link's code, exchanged with the verifier this browser kept.
export async function verifyCustomerSignIn(
  event: H3Event,
  code: string,
): Promise<{ authIdentityId: string; email: string }> {
  const verifier = getCookie(event, PKCE_COOKIE)
  if (!verifier) throw new CustomerSignInLinkInvalidError()
  const { url, anonKey } = authConfig(event)
  const response = await fetch(`${url}/auth/v1/token?grant_type=pkce`, {
    method: 'POST',
    headers: { apikey: anonKey, 'content-type': 'application/json' },
    body: JSON.stringify({ auth_code: code, code_verifier: verifier }),
  })
  deleteCookie(event, PKCE_COOKIE, { path: '/' })
  if (!response.ok) throw new CustomerSignInLinkInvalidError()
  const session = (await response.json()) as ExchangedSession
  if (!session.user?.email) throw new CustomerSignInLinkInvalidError()
  writeCustomerSession(event, session.access_token, session.refresh_token)
  return { authIdentityId: session.user.id, email: session.user.email }
}

function writeCustomerSession(event: H3Event, accessToken: string, refreshToken: string) {
  setCookie(event, ACCESS_COOKIE, accessToken, cookieOptions(SESSION_MAX_AGE_SECONDS))
  setCookie(event, REFRESH_COOKIE, refreshToken, cookieOptions(SESSION_MAX_AGE_SECONDS))
}

export async function signOutCustomer(event: H3Event): Promise<void> {
  const accessToken = getCookie(event, ACCESS_COOKIE)
  deleteCookie(event, ACCESS_COOKIE, { path: '/' })
  deleteCookie(event, REFRESH_COOKIE, { path: '/' })
  if (!accessToken) return
  const { url, anonKey } = authConfig(event)
  // Revokes the refresh token server-side; best effort — the cookies are
  // already gone from this browser.
  await fetch(`${url}/auth/v1/logout`, {
    method: 'POST',
    headers: { apikey: anonKey, authorization: `Bearer ${accessToken}` },
  }).catch(() => undefined)
}

let jwksKeySet: ReturnType<typeof createSupabaseJwksKeySet> | null = null

// The auth identity behind this browser's Customer cookies, refreshing an
// expired access token; null when there is no valid sign-in.
export async function resolveCustomerIdentity(event: H3Event): Promise<string | null> {
  const accessToken = getCookie(event, ACCESS_COOKIE)
  const refreshToken = getCookie(event, REFRESH_COOKIE)
  if (!accessToken || !refreshToken) return null
  const { url, anonKey } = authConfig(event)
  jwksKeySet ??= createSupabaseJwksKeySet(url)
  const verified = await verifyAccessTokenLocally(accessToken, jwksKeySet)
  if (verified) return verified.userId
  const refreshed = await createSupabaseAuthClient(url, anonKey).auth.refreshSession({
    refresh_token: refreshToken,
  })
  if (refreshed.error || !refreshed.data.session) return null
  writeCustomerSession(
    event,
    refreshed.data.session.access_token,
    refreshed.data.session.refresh_token,
  )
  return refreshed.data.session.user.id
}

// The signed-in person's CustomerProfile, or null. Seeded Tenant (D-01).
export async function findCustomerProfile(
  event: H3Event,
): Promise<{ profile: CustomerProfile; sql: ReturnType<typeof getSharedDatabaseClient> } | null> {
  const authIdentityId = await resolveCustomerIdentity(event)
  if (!authIdentityId) return null
  const sql = getSharedDatabaseClient(authConfig(event).databaseUrl)
  const tenantId = await getSeededTenantId(sql)
  const profile = await createPostgresCustomerProfileRepository(sql).findByAuthIdentity(
    tenantId,
    authIdentityId,
  )
  return profile ? { profile, sql } : null
}

// The gate of every /api/customer/* route that reads or changes a profile.
export async function requireCustomerProfile(event: H3Event) {
  const found = await findCustomerProfile(event)
  if (!found) throw createError({ statusCode: 401, statusMessage: 'Not signed in.' })
  return found
}

// D-82 "Zmazať profil": the auth identity goes too (the profile row
// cascades from it). Service-role call, server-side only (D-31).
export async function deleteCustomerAuthIdentity(
  event: H3Event,
  authIdentityId: string,
): Promise<void> {
  const { url, serviceRoleKey } = authConfig(event)
  const response = await fetch(`${url}/auth/v1/admin/users/${authIdentityId}`, {
    method: 'DELETE',
    headers: { apikey: serviceRoleKey, authorization: `Bearer ${serviceRoleKey}` },
  })
  if (!response.ok && response.status !== 404) {
    throw new Error(`Supabase Auth refused to delete the identity: ${response.status}`)
  }
}
