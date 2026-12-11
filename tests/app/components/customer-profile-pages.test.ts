import { describe, expect, it } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { readBody } from 'h3'
import { mountSuspended, registerEndpoint } from '@nuxt/test-utils/runtime'
import SignInPage from '~/pages/prihlasenie/index.vue'
import ProfilePage from '~/pages/profil.vue'
import PublicLayout from '~/layouts/public.vue'

// D-82: the optional CustomerProfile in the public surface.
const profile = {
  email: 'jana@example.sk',
  name: 'Jana Nová',
  phone: '+421900123456',
  addresses: [{ id: 1, label: 'Doma', address: 'Hlavná 1, Jacovce' }],
  marketingConsent: false,
  marketingConsentVersion: 'marketing-2026-11-19',
}

// Lets the page's own requests (issued after mount) answer and render.
async function settle() {
  for (let i = 0; i < 10; i++) {
    await new Promise((resolve) => setTimeout(resolve, 20))
    await flushPromises()
  }
}

function resetProfileState() {
  useState('customer-profile').value = null
  useState('customer-profile-status').value = 'unknown'
}

describe('sign-in page (D-82)', () => {
  it('sends the link and says to check the e-mail, without telling whether it is known', async () => {
    const posted: unknown[] = []
    registerEndpoint('/api/customer/session/link', {
      method: 'POST',
      handler: async (event) => {
        posted.push(await readBody(event))
        return { sent: true }
      },
    })
    const page = await mountSuspended(SignInPage)
    await page.find('input[type="email"]').setValue('jana@example.sk')
    await page.find('form').trigger('submit')
    await flushPromises()

    await settle()
    expect(page.text()).toContain('Skontrolujte si e-mail')
    expect(posted).toEqual([{ email: 'jana@example.sk' }])
    expect(page.text()).toContain('Ak je adresa jana@example.sk správna')
  })
})

describe('public header (D-82, D-14)', () => {
  it('offers "Prihlásiť sa" to someone not signed in, and keeps the staff sign-in out of the header', async () => {
    resetProfileState()
    registerEndpoint('/api/customer/me', () => {
      throw createError({ statusCode: 401 })
    })
    const layout = await mountSuspended(PublicLayout)
    await flushPromises()

    expect(layout.find('header a[href="/prihlasenie"]').text()).toBe('Prihlásiť sa')
    expect(layout.find('header a[href="/login"]').exists()).toBe(false)
  })

  it('offers "Môj profil" once signed in', async () => {
    resetProfileState()
    registerEndpoint('/api/customer/me', () => profile)
    const layout = await mountSuspended(PublicLayout)
    await flushPromises()

    expect(layout.find('header a[href="/profil"]').text()).toBe('Môj profil')
  })
})

describe('profile page (D-82)', () => {
  it('shows the details, the reservations, the addresses and the marketing choice', async () => {
    resetProfileState()
    registerEndpoint('/api/customer/me', () => profile)
    registerEndpoint('/api/customer/reservations', () => [
      {
        reservationGroupId: 42,
        lines: [
          {
            reservationId: 1,
            assetTypeName: 'Vŕtacie kladivo',
            startDay: '2026-12-10',
            endDay: '2026-12-12',
            startMinute: null,
            endMinute: null,
            state: 'confirmed',
            handedOut: true,
            returned: false,
          },
        ],
      },
    ])
    const page = await mountSuspended(ProfilePage)
    await settle()

    expect((page.find('input[autocomplete="name"]').element as HTMLInputElement).value).toBe(
      'Jana Nová',
    )
    expect(page.text()).toContain('Rezervácia č. 42')
    expect(page.text()).toContain('u vás')
    expect(page.text()).toContain('Doma')
    expect(page.text()).toContain('Chcem dostávať ponuky a zľavy e-mailom')
    expect(page.text()).toContain('Zmazať profil')
  })

  it('saves name and phone', async () => {
    resetProfileState()
    registerEndpoint('/api/customer/me', () => profile)
    registerEndpoint('/api/customer/reservations', () => [])
    const patched: unknown[] = []
    registerEndpoint('/api/customer/me', {
      method: 'PATCH',
      handler: async (event) => {
        const body = await readBody(event)
        patched.push(body)
        return body
      },
    })
    const page = await mountSuspended(ProfilePage)
    await flushPromises()
    await page.find('input[autocomplete="tel"]').setValue('+421911000000')
    await page.find('form').trigger('submit')
    await flushPromises()

    await settle()
    expect(page.text()).toContain('Uložené.')
    expect(patched).toEqual([{ name: 'Jana Nová', phone: '+421911000000' }])
  })
})
