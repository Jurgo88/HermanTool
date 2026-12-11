import { beforeEach, describe, expect, it } from 'vitest'
import type { TenantId } from '../../../../server/contexts/_shared'
import {
  CustomerProfileAddressLimitError,
  CustomerProfileAddressNotFoundError,
  InvalidCustomerProfileError,
  MAX_PROFILE_ADDRESSES,
  addCustomerProfileAddress,
  deleteCustomerProfileAddress,
  ensureCustomerProfile,
  profileMarketingConsent,
  setProfileMarketingConsent,
  updateCustomerProfileAddress,
  updateCustomerProfileDetails,
  type CustomerProfile,
  type CustomerProfileAddress,
  type CustomerProfileRepository,
} from '../../../../server/contexts/customer-identity-compliance/customer-profile'
import {
  MarketingConsentVersionMismatchError,
  type MarketingConsentEvent,
  type MarketingConsentRepository,
} from '../../../../server/contexts/customer-identity-compliance/marketing-consent'

// D-82: the optional CustomerProfile — never a Customer (D-14 stays).
const tenantA = '11111111-1111-1111-1111-111111111111' as TenantId
const tenantB = '22222222-2222-2222-2222-222222222222' as TenantId
const VERSION = 'marketing-test-1'

function fakeProfiles(): CustomerProfileRepository & { rows: CustomerProfile[] } {
  const rows: CustomerProfile[] = []
  const addresses: (CustomerProfileAddress & { tenantId: TenantId; profileId: number })[] = []
  let nextId = 1
  return {
    rows,
    async findByAuthIdentity(tenantId, authIdentityId) {
      return (
        rows.find((r) => r.tenantId === tenantId && r.authIdentityId === authIdentityId) ?? null
      )
    },
    async insert(tenantId, p) {
      const row = { id: nextId++, tenantId, name: '', phone: '', ...p }
      rows.push(row)
      return row
    },
    async updateEmail(tenantId, id, emailNormalised) {
      const row = rows.find((r) => r.tenantId === tenantId && r.id === id)
      if (row) row.emailNormalised = emailNormalised
    },
    async updateDetails(tenantId, id, p) {
      const row = rows.find((r) => r.tenantId === tenantId && r.id === id)!
      Object.assign(row, p)
      return row
    },
    async delete(tenantId, id) {
      const i = rows.findIndex((r) => r.tenantId === tenantId && r.id === id)
      if (i >= 0) rows.splice(i, 1)
    },
    async listAddresses(tenantId, profileId) {
      return addresses.filter((a) => a.tenantId === tenantId && a.profileId === profileId)
    },
    async insertAddress(tenantId, profileId, p) {
      const row = { id: nextId++, tenantId, profileId, ...p }
      addresses.push(row)
      return row
    },
    async updateAddress(tenantId, profileId, addressId, p) {
      const row = addresses.find(
        (a) => a.tenantId === tenantId && a.profileId === profileId && a.id === addressId,
      )
      if (!row) return null
      Object.assign(row, p)
      return row
    },
    async deleteAddress(tenantId, profileId, addressId) {
      const i = addresses.findIndex(
        (a) => a.tenantId === tenantId && a.profileId === profileId && a.id === addressId,
      )
      if (i < 0) return false
      addresses.splice(i, 1)
      return true
    },
  }
}

function fakeConsents(): MarketingConsentRepository & { events: MarketingConsentEvent[] } {
  const events: MarketingConsentEvent[] = []
  let nextId = 1
  return {
    events,
    async insertEvent(tenantId, params) {
      const event = { id: nextId++, tenantId, recordedAt: new Date(), ...params }
      events.push(event)
      return event
    },
    async listEventsForContact(tenantId, email) {
      return events.filter((e) => e.tenantId === tenantId && e.emailNormalised === email)
    },
    async listAllEvents(tenantId) {
      return events.filter((e) => e.tenantId === tenantId)
    },
    async insertUnsubscribeToken() {},
    async findUnsubscribeToken() {
      return null
    },
    async deleteWithdrawnContact() {
      return false
    },
  }
}

let profiles: ReturnType<typeof fakeProfiles>
let consents: ReturnType<typeof fakeConsents>

beforeEach(() => {
  profiles = fakeProfiles()
  consents = fakeConsents()
})

const signIn = (email = ' Jana@Example.SK ', authIdentityId = 'auth-1', tenantId = tenantA) =>
  ensureCustomerProfile(profiles, { tenantId, authIdentityId, email })

describe('ensureCustomerProfile (D-82)', () => {
  it('creates the profile on the first sign-in, with the e-mail normalised', async () => {
    const { profile, created } = await signIn()
    expect(created).toBe(true)
    expect(profile).toMatchObject({ emailNormalised: 'jana@example.sk', name: '', phone: '' })
  })

  it('finds it on a later sign-in, and follows a changed sign-in e-mail', async () => {
    const first = await signIn()
    const again = await signIn('nova@example.sk')
    expect(again.created).toBe(false)
    expect(again.profile.id).toBe(first.profile.id)
    expect(again.profile.emailNormalised).toBe('nova@example.sk')
  })

  it('keeps Tenants apart (FR-33)', async () => {
    const a = await signIn()
    const b = await signIn(undefined, 'auth-1', tenantB)
    expect(b.created).toBe(true)
    expect(b.profile.id).not.toBe(a.profile.id)
  })
})

describe('updateCustomerProfileDetails (D-82)', () => {
  it('saves trimmed name and phone, and allows them empty', async () => {
    const { profile } = await signIn()
    const updated = await updateCustomerProfileDetails(profiles, {
      tenantId: tenantA,
      profileId: profile.id,
      name: '  Jana Nová ',
      phone: ' +421 900 123 456 ',
    })
    expect(updated).toMatchObject({ name: 'Jana Nová', phone: '+421 900 123 456' })
    const cleared = await updateCustomerProfileDetails(profiles, {
      tenantId: tenantA,
      profileId: profile.id,
      name: '',
      phone: '',
    })
    expect(cleared).toMatchObject({ name: '', phone: '' })
  })

  it('refuses something that is not a phone number', async () => {
    const { profile } = await signIn()
    await expect(
      updateCustomerProfileDetails(profiles, {
        tenantId: tenantA,
        profileId: profile.id,
        name: 'Jana',
        phone: 'call me',
      }),
    ).rejects.toThrow(InvalidCustomerProfileError)
  })
})

describe('profile addresses (D-82, D-74)', () => {
  it('adds, edits and removes the person’s own addresses', async () => {
    const { profile } = await signIn()
    const ref = { tenantId: tenantA, profileId: profile.id }
    const added = await addCustomerProfileAddress(profiles, {
      ...ref,
      label: ' Doma ',
      address: ' Hlavná 1, Jacovce ',
    })
    expect(added).toMatchObject({ label: 'Doma', address: 'Hlavná 1, Jacovce' })
    const edited = await updateCustomerProfileAddress(profiles, {
      ...ref,
      addressId: added.id,
      label: 'Chata',
      address: 'Lesná 5, Kovarce',
    })
    expect(edited.label).toBe('Chata')
    await deleteCustomerProfileAddress(profiles, { ...ref, addressId: added.id })
    expect(await profiles.listAddresses(tenantA, profile.id)).toEqual([])
  })

  it('refuses an empty address and more than the limit', async () => {
    const { profile } = await signIn()
    const ref = { tenantId: tenantA, profileId: profile.id, label: '' }
    await expect(addCustomerProfileAddress(profiles, { ...ref, address: '   ' })).rejects.toThrow(
      InvalidCustomerProfileError,
    )
    for (let i = 0; i < MAX_PROFILE_ADDRESSES; i++) {
      await addCustomerProfileAddress(profiles, { ...ref, address: `Ulica ${i}` })
    }
    await expect(
      addCustomerProfileAddress(profiles, { ...ref, address: 'Jedna navyše' }),
    ).rejects.toThrow(CustomerProfileAddressLimitError)
  })

  it("never touches another person's address", async () => {
    const jana = (await signIn()).profile
    const peter = (await signIn('peter@example.sk', 'auth-2')).profile
    const address = await addCustomerProfileAddress(profiles, {
      tenantId: tenantA,
      profileId: jana.id,
      label: '',
      address: 'Hlavná 1',
    })
    await expect(
      deleteCustomerProfileAddress(profiles, {
        tenantId: tenantA,
        profileId: peter.id,
        addressId: address.id,
      }),
    ).rejects.toThrow(CustomerProfileAddressNotFoundError)
  })
})

describe('profile marketing choice (D-82, #216)', () => {
  it('records the choice in the consent log with source "profile" and the text version', async () => {
    const { profile } = await signIn()
    const params = { tenantId: tenantA, profile, currentVersion: VERSION }
    expect(
      await setProfileMarketingConsent(consents, {
        ...params,
        granted: true,
        shownVersion: VERSION,
      }),
    ).toBe(true)
    expect(consents.events.at(-1)).toMatchObject({
      emailNormalised: 'jana@example.sk',
      granted: true,
      source: 'profile',
      consentTextVersion: VERSION,
    })
    expect(
      await setProfileMarketingConsent(consents, {
        ...params,
        granted: false,
        shownVersion: undefined,
      }),
    ).toBe(false)
    expect(await profileMarketingConsent(consents, { tenantId: tenantA, profile })).toBe(false)
  })

  it('reads a yes given at checkout as the choice in force', async () => {
    const { profile } = await signIn()
    await consents.insertEvent(tenantA, {
      emailNormalised: 'jana@example.sk',
      customerId: 7,
      granted: true,
      consentTextVersion: VERSION,
      source: 'checkout',
    })
    expect(await profileMarketingConsent(consents, { tenantId: tenantA, profile })).toBe(true)
  })

  it('refuses a yes to a text other than the current one, and records nothing for no change', async () => {
    const { profile } = await signIn()
    const params = { tenantId: tenantA, profile, currentVersion: VERSION }
    await expect(
      setProfileMarketingConsent(consents, { ...params, granted: true, shownVersion: 'old-text' }),
    ).rejects.toThrow(MarketingConsentVersionMismatchError)
    await setProfileMarketingConsent(consents, {
      ...params,
      granted: false,
      shownVersion: undefined,
    })
    expect(consents.events).toEqual([])
  })
})
