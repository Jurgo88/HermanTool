// D-82: the signed-in person's CustomerProfile in the public surface —
// header link, /profil, checkout prefill. Read in the browser after the
// page is up (personal data is never server-rendered into a cached page);
// 401 simply means nobody is signed in.
export interface CustomerProfileAddressView {
  id: number
  label: string
  address: string
}

export interface CustomerProfileView {
  email: string
  name: string
  phone: string
  addresses: CustomerProfileAddressView[]
  marketingConsent: boolean
  marketingConsentVersion: string
}

export function useCustomerProfile() {
  const profile = useState<CustomerProfileView | null>('customer-profile', () => null)
  const status = useState<'unknown' | 'signed-out' | 'signed-in'>(
    'customer-profile-status',
    () => 'unknown',
  )

  async function load(force = false) {
    if (!force && status.value !== 'unknown') return
    try {
      profile.value = await $fetch<CustomerProfileView>('/api/customer/me')
      status.value = 'signed-in'
    } catch {
      profile.value = null
      status.value = 'signed-out'
    }
  }

  async function signOut() {
    await $fetch('/api/customer/session/logout', { method: 'POST' }).catch(() => undefined)
    profile.value = null
    status.value = 'signed-out'
  }

  return { profile, status, load, signOut }
}
