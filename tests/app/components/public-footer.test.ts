import { describe, expect, it } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import PublicFooter from '~/components/PublicFooter.vue'

// C-32 (D-59, #301, #303): the public footer, from the Tenant's settings.
const day = { open: '07:00', close: '17:00' }
const info = {
  openingHours: {
    '1': day,
    '2': day,
    '3': day,
    '4': day,
    '5': day,
    '6': { open: '08:00', close: '12:00' },
    '7': null,
  },
  phone: '+421 911 503 696',
  phoneHref: 'tel:+421911503696',
  email: 'greenstar@greenstar.sk',
  address: 'Májová 103, 956 21 Jacovce',
  mapEmbedUrl: 'https://www.google.com/maps?q=48.59%2C18.15&output=embed',
  mapLink: 'https://www.google.com/maps/search/?api=1&query=48.59%2C18.15',
}

describe('PublicFooter (C-32)', () => {
  it('shows how to reach the shop and when it is open, days joined', async () => {
    const footer = await mountSuspended(PublicFooter, { props: { info } })
    const hrefs = footer.findAll('a').map((a) => a.attributes('href'))

    expect(hrefs).toEqual(
      expect.arrayContaining([
        'tel:+421911503696',
        'mailto:greenstar@greenstar.sk',
        'https://www.google.com/maps/search/?api=1&query=48.59%2C18.15',
      ]),
    )
    expect(footer.find('address').text()).toBe('Májová 103, 956 21 Jacovce')
    expect(footer.find('dl').text()).toContain('Po – Pi')
    expect(footer.find('dl').text()).toContain('7:00 – 17:00')
    expect(footer.find('dl').text()).toContain('zatvorené')
  })

  it('leaves out what the Tenant has not set yet, keeping the legal lines', async () => {
    const footer = await mountSuspended(PublicFooter, {
      props: {
        info: {
          ...info,
          openingHours: null,
          phone: null,
          phoneHref: null,
          email: null,
          address: null,
          mapLink: null,
        },
      },
    })

    expect(footer.find('#public-footer-contact').exists()).toBe(false)
    expect(footer.find('#public-footer-hours').exists()).toBe(false)
    expect(footer.text()).toContain('IČO 52467694')
    const hrefs = footer.findAll('a').map((a) => a.attributes('href'))
    expect(hrefs).toEqual(expect.arrayContaining(['/podmienky', '/sukromie', '/login']))
  })
})
