import { beforeEach, describe, expect, it } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import ShopInfo from '~/components/ShopInfo.vue'
import { sk } from '~/i18n/sk'
import type { ShopInfoView } from '~/composables/useShopInfo'

// S-01 (D-59, D-42, D-97; #301, #303, #383): hours (also pickup and
// return), contact and map. The Google map is loaded only after the
// Visitor asks for it (click-to-load); the link is always there.
const weekday = { open: '07:00', close: '17:00' }
const info: ShopInfoView = {
  openingHours: {
    1: weekday,
    2: weekday,
    3: weekday,
    4: weekday,
    5: weekday,
    6: { open: '08:00', close: '12:00' },
    7: null,
  },
  phone: '+421 911 503 696',
  phoneHref: 'tel:+421911503696',
  email: 'greenstar@greenstar.sk',
  address: 'Májová 103, 956 21 Jacovce',
  mapEmbedUrl: 'https://www.google.com/maps?q=48.59%2C18.15&z=16&hl=sk&output=embed',
  mapLink: 'https://www.google.com/maps/search/?api=1&query=48.59%2C18.15',
}

describe('ShopInfo (S-01, #301, #302, #303)', () => {
  beforeEach(() => {
    useConsent().choice.value = null
  })

  it('lists the opening hours with a closed Sunday and says they are the pickup hours', async () => {
    const wrapper = await mountSuspended(ShopInfo, { props: { info } })
    const text = wrapper.find('.shop-info__hours').text()

    expect(text).toContain('Po – Pi')
    expect(text).toContain('7:00 – 17:00')
    expect(text).toContain(sk.shopInfo.closed)
    expect(wrapper.text()).toContain(sk.shopInfo.hoursNote)
  })

  it('links the phone and e-mail and shows the address', async () => {
    const wrapper = await mountSuspended(ShopInfo, { props: { info } })

    expect(wrapper.find('a[href="tel:+421911503696"]').text()).toBe('+421 911 503 696')
    expect(wrapper.find('a[href="mailto:greenstar@greenstar.sk"]').exists()).toBe(true)
    expect(wrapper.text()).toContain('Májová 103, 956 21 Jacovce')
  })

  it('loads nothing from Google without consent for maps (D-97, D-98)', async () => {
    const wrapper = await mountSuspended(ShopInfo, { props: { info } })

    expect(wrapper.find('iframe').exists()).toBe(false)
    expect(wrapper.text()).toContain(sk.shopInfo.mapConsentNote)
    expect(wrapper.find('.shop-info__map-link').attributes('href')).toBe(info.mapLink)
    expect(wrapper.find('.shop-info__map-link').text()).toBe(sk.shopInfo.mapLink)
  })

  it('shows the map once asked, and records that as consent for maps', async () => {
    const wrapper = await mountSuspended(ShopInfo, { props: { info } })

    await wrapper.find('.shop-info__map-placeholder button').trigger('click')

    const frame = wrapper.find('iframe')
    expect(frame.attributes('src')).toBe(info.mapEmbedUrl)
    expect(frame.attributes('title')).toContain('Májová 103')
    expect(useConsent().allows('maps')).toBe(true)
  })

  it('shows the map straight away when maps were accepted in the cookie choice', async () => {
    useConsent().acceptAll()
    const wrapper = await mountSuspended(ShopInfo, { props: { info } })

    expect(wrapper.find('iframe').exists()).toBe(true)
  })

  it('shows the map link alone when there is nothing to embed', async () => {
    const wrapper = await mountSuspended(ShopInfo, {
      props: { info: { ...info, mapEmbedUrl: null } },
    })

    expect(wrapper.find('.shop-info__map-placeholder').exists()).toBe(false)
    expect(wrapper.find('.shop-info__map-link').text()).toBe(sk.shopInfo.mapLink)
  })

  it('leaves out what the Tenant has not set', async () => {
    const wrapper = await mountSuspended(ShopInfo, {
      props: {
        info: {
          ...info,
          openingHours: null,
          phone: null,
          phoneHref: null,
          email: null,
          mapLink: null,
          mapEmbedUrl: null,
        },
      },
    })

    expect(wrapper.find('.shop-info__hours').exists()).toBe(false)
    expect(wrapper.find('a[href^="tel:"]').exists()).toBe(false)
    expect(wrapper.find('.shop-info__map').exists()).toBe(false)
  })
})
