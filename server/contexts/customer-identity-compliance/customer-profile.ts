// D-82 (amends D-14): the optional CustomerProfile — a person's own,
// persistent record with the Tenant, signed in by an e-mail link. NOT a
// Customer: the per-group Customer record (customer.ts) stays as D-14 has
// it, captured at checkout and erased on D-69's clock. A profile prefills
// checkout and links the person's ReservationGroups; editing it never
// rewrites a Customer. Kept until the person deletes it (owner decision).
import type postgres from 'postgres'
import type { TenantId } from '../_shared'
import { normaliseEmail } from './contact'
import {
  isConsentActive,
  MarketingConsentVersionMismatchError,
  type MarketingConsentRepository,
} from './marketing-consent'
import { CustomerIdentityComplianceError } from './types'

export interface CustomerProfile {
  id: number
  tenantId: TenantId
  authIdentityId: string
  emailNormalised: string
  name: string
  phone: string
}

export interface CustomerProfileAddress {
  id: number
  label: string
  address: string
}

export const MAX_PROFILE_ADDRESSES = 10
const MAX_NAME_LENGTH = 200
const MAX_PHONE_LENGTH = 40
const MAX_LABEL_LENGTH = 60
const MAX_ADDRESS_LENGTH = 300

export class CustomerProfileNotFoundError extends CustomerIdentityComplianceError {
  constructor() {
    super('No CustomerProfile for this sign-in.')
  }
}

export class InvalidCustomerProfileError extends CustomerIdentityComplianceError {
  constructor(reason: string) {
    super(`Invalid CustomerProfile details: ${reason}.`)
  }
}

export class CustomerProfileAddressLimitError extends CustomerIdentityComplianceError {
  constructor() {
    super(`A CustomerProfile keeps at most ${MAX_PROFILE_ADDRESSES} addresses.`)
  }
}

export class CustomerProfileAddressNotFoundError extends CustomerIdentityComplianceError {
  constructor(id: number) {
    super(`CustomerProfile address ${id} not found.`)
  }
}

export interface CustomerProfileRepository {
  findByAuthIdentity(tenantId: TenantId, authIdentityId: string): Promise<CustomerProfile | null>
  insert(
    tenantId: TenantId,
    params: { authIdentityId: string; emailNormalised: string },
  ): Promise<CustomerProfile>
  updateEmail(tenantId: TenantId, id: number, emailNormalised: string): Promise<void>
  updateDetails(
    tenantId: TenantId,
    id: number,
    params: { name: string; phone: string },
  ): Promise<CustomerProfile>
  delete(tenantId: TenantId, id: number): Promise<void>
  listAddresses(tenantId: TenantId, profileId: number): Promise<CustomerProfileAddress[]>
  insertAddress(
    tenantId: TenantId,
    profileId: number,
    params: { label: string; address: string },
  ): Promise<CustomerProfileAddress>
  updateAddress(
    tenantId: TenantId,
    profileId: number,
    addressId: number,
    params: { label: string; address: string },
  ): Promise<CustomerProfileAddress | null>
  deleteAddress(tenantId: TenantId, profileId: number, addressId: number): Promise<boolean>
}

// The first sign-in creates the profile; a later one finds it. The e-mail
// follows the auth identity (a changed sign-in e-mail is the verified one).
export async function ensureCustomerProfile(
  repo: CustomerProfileRepository,
  params: { tenantId: TenantId; authIdentityId: string; email: string },
): Promise<{ profile: CustomerProfile; created: boolean }> {
  const emailNormalised = normaliseEmail(params.email)
  const existing = await repo.findByAuthIdentity(params.tenantId, params.authIdentityId)
  if (existing) {
    if (existing.emailNormalised !== emailNormalised) {
      await repo.updateEmail(params.tenantId, existing.id, emailNormalised)
      return { profile: { ...existing, emailNormalised }, created: false }
    }
    return { profile: existing, created: false }
  }
  const profile = await repo.insert(params.tenantId, {
    authIdentityId: params.authIdentityId,
    emailNormalised,
  })
  return { profile, created: true }
}

// Name and phone only — the e-mail is the sign-in identity, changed in
// Supabase Auth, never typed here. Empty is allowed (not filled in yet).
export async function updateCustomerProfileDetails(
  repo: CustomerProfileRepository,
  params: { tenantId: TenantId; profileId: number; name: string; phone: string },
): Promise<CustomerProfile> {
  const name = params.name.trim()
  const phone = params.phone.trim()
  if (name.length > MAX_NAME_LENGTH) throw new InvalidCustomerProfileError('name is too long')
  if (phone.length > MAX_PHONE_LENGTH) throw new InvalidCustomerProfileError('phone is too long')
  if (phone && !/^[+\d][\d\s/()-]{5,}$/.test(phone)) {
    throw new InvalidCustomerProfileError('phone is not a phone number')
  }
  return repo.updateDetails(params.tenantId, params.profileId, { name, phone })
}

function cleanAddress(params: { label: string; address: string }) {
  const label = params.label.trim()
  const address = params.address.trim()
  if (!address) throw new InvalidCustomerProfileError('address must not be empty')
  if (address.length > MAX_ADDRESS_LENGTH)
    throw new InvalidCustomerProfileError('address is too long')
  if (label.length > MAX_LABEL_LENGTH) throw new InvalidCustomerProfileError('label is too long')
  return { label, address }
}

export async function addCustomerProfileAddress(
  repo: CustomerProfileRepository,
  params: { tenantId: TenantId; profileId: number; label: string; address: string },
): Promise<CustomerProfileAddress> {
  const clean = cleanAddress(params)
  const existing = await repo.listAddresses(params.tenantId, params.profileId)
  if (existing.length >= MAX_PROFILE_ADDRESSES) throw new CustomerProfileAddressLimitError()
  return repo.insertAddress(params.tenantId, params.profileId, clean)
}

export async function updateCustomerProfileAddress(
  repo: CustomerProfileRepository,
  params: {
    tenantId: TenantId
    profileId: number
    addressId: number
    label: string
    address: string
  },
): Promise<CustomerProfileAddress> {
  const updated = await repo.updateAddress(
    params.tenantId,
    params.profileId,
    params.addressId,
    cleanAddress(params),
  )
  if (!updated) throw new CustomerProfileAddressNotFoundError(params.addressId)
  return updated
}

export async function deleteCustomerProfileAddress(
  repo: CustomerProfileRepository,
  params: { tenantId: TenantId; profileId: number; addressId: number },
): Promise<void> {
  const deleted = await repo.deleteAddress(params.tenantId, params.profileId, params.addressId)
  if (!deleted) throw new CustomerProfileAddressNotFoundError(params.addressId)
}

// #216's log, source "profile": the choice in force is the latest event
// for the e-mail, wherever it was made (checkout, unsubscribe, profile).
export async function profileMarketingConsent(
  consentRepo: MarketingConsentRepository,
  params: { tenantId: TenantId; profile: CustomerProfile },
): Promise<boolean> {
  return isConsentActive(
    await consentRepo.listEventsForContact(params.tenantId, params.profile.emailNormalised),
  )
}

export async function setProfileMarketingConsent(
  consentRepo: MarketingConsentRepository,
  params: {
    tenantId: TenantId
    profile: CustomerProfile
    granted: boolean
    shownVersion: string | undefined
    currentVersion: string
  },
): Promise<boolean> {
  const active = await profileMarketingConsent(consentRepo, params)
  if (active === params.granted) return active
  if (params.granted && params.shownVersion !== params.currentVersion) {
    throw new MarketingConsentVersionMismatchError()
  }
  await consentRepo.insertEvent(params.tenantId, {
    emailNormalised: params.profile.emailNormalised,
    customerId: null,
    granted: params.granted,
    consentTextVersion: params.granted ? params.currentVersion : null,
    source: 'profile',
  })
  return params.granted
}

// --- Postgres ---------------------------------------------------------

interface ProfileRow {
  id: number
  tenant_id: string
  auth_identity_id: string
  email_normalised: string
  name: string
  phone: string
}

const mapProfile = (row: ProfileRow): CustomerProfile => ({
  id: row.id,
  tenantId: row.tenant_id as TenantId,
  authIdentityId: row.auth_identity_id,
  emailNormalised: row.email_normalised,
  name: row.name,
  phone: row.phone,
})

interface AddressRow {
  id: number
  label: string
  address: string
}

const mapAddress = (row: AddressRow): CustomerProfileAddress => ({
  id: row.id,
  label: row.label,
  address: row.address,
})

export function createPostgresCustomerProfileRepository(
  sql: postgres.Sql,
): CustomerProfileRepository {
  return {
    async findByAuthIdentity(tenantId, authIdentityId) {
      const rows = await sql<ProfileRow[]>`
        select * from customer_profiles
        where tenant_id = ${tenantId} and auth_identity_id = ${authIdentityId}
      `
      return rows[0] ? mapProfile(rows[0]) : null
    },
    async insert(tenantId, p) {
      const rows = await sql<ProfileRow[]>`
        insert into customer_profiles (tenant_id, auth_identity_id, email_normalised)
        values (${tenantId}, ${p.authIdentityId}, ${p.emailNormalised})
        returning *
      `
      return mapProfile(rows[0]!)
    },
    async updateEmail(tenantId, id, emailNormalised) {
      await sql`
        update customer_profiles set email_normalised = ${emailNormalised}, updated_at = now()
        where tenant_id = ${tenantId} and id = ${id}
      `
    },
    async updateDetails(tenantId, id, p) {
      const rows = await sql<ProfileRow[]>`
        update customer_profiles set name = ${p.name}, phone = ${p.phone}, updated_at = now()
        where tenant_id = ${tenantId} and id = ${id}
        returning *
      `
      if (!rows[0]) throw new CustomerProfileNotFoundError()
      return mapProfile(rows[0])
    },
    async delete(tenantId, id) {
      await sql`delete from customer_profiles where tenant_id = ${tenantId} and id = ${id}`
    },
    async listAddresses(tenantId, profileId) {
      const rows = await sql<AddressRow[]>`
        select id, label, address from customer_profile_addresses
        where tenant_id = ${tenantId} and customer_profile_id = ${profileId}
        order by id
      `
      return rows.map(mapAddress)
    },
    async insertAddress(tenantId, profileId, p) {
      const rows = await sql<AddressRow[]>`
        insert into customer_profile_addresses (tenant_id, customer_profile_id, label, address)
        values (${tenantId}, ${profileId}, ${p.label}, ${p.address})
        returning id, label, address
      `
      return mapAddress(rows[0]!)
    },
    async updateAddress(tenantId, profileId, addressId, p) {
      const rows = await sql<AddressRow[]>`
        update customer_profile_addresses set label = ${p.label}, address = ${p.address}
        where tenant_id = ${tenantId} and customer_profile_id = ${profileId} and id = ${addressId}
        returning id, label, address
      `
      return rows[0] ? mapAddress(rows[0]) : null
    },
    async deleteAddress(tenantId, profileId, addressId) {
      const rows = await sql`
        delete from customer_profile_addresses
        where tenant_id = ${tenantId} and customer_profile_id = ${profileId} and id = ${addressId}
        returning id
      `
      return rows.length > 0
    },
  }
}
