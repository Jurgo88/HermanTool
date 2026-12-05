// S-03 Dovoz a odvoz (D-74, #268): one service, priced by the server from
// the road distance; this component shapes the request and shows the answer.
import { describe, expect, it } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import DeliveryCollectionChoice, {
  type DeliveryOfferView,
  type DeliveryQuoteView,
  type DeliveryRequestView,
} from '~/components/DeliveryCollectionChoice.vue'
import { sk } from '~/i18n/sk'

const offer: DeliveryOfferView = {
  offered: true,
  mapPricing: true,
  perKmRate: { amount: 150, currency: 'EUR' },
  flatFee: null,
  maxDistanceKm: 40,
  originAddress: 'Májová 103, 956 21 Jacovce',
}

const service = (patch: Partial<DeliveryRequestView> = {}): DeliveryRequestView[] =>
  (['delivery', 'collection'] as const).map((leg) => ({
    leg,
    timeWindow: 'morning',
    outsideZone: false,
    municipalityId: null,
    address: 'Hlavná 1, Topoľčany',
    ...patch,
  }))

const mount = (props: {
  offer?: DeliveryOfferView
  modelValue?: DeliveryRequestView[]
  quoted?: DeliveryQuoteView | null
}) =>
  mountSuspended(DeliveryCollectionChoice, {
    props: { offer, modelValue: [], quoted: null, ...props },
  })

const lastEmitted = (wrapper: Awaited<ReturnType<typeof mount>>) =>
  (wrapper.emitted('update:modelValue')!.at(-1) as [DeliveryRequestView[]])[0]

describe('DeliveryCollectionChoice (D-74)', () => {
  it('states the terms: rate per km from the shop and the maximum distance', async () => {
    const wrapper = await mount({})
    expect(wrapper.text()).toContain('Májová 103, 956 21 Jacovce')
    expect(wrapper.text()).toContain(sk.deliveryChoice.maxDistanceNote.replace('{km}', '40'))
  })

  it('choosing the service asks for both legs together', async () => {
    const wrapper = await mount({})
    await wrapper.find('input[type="checkbox"]').setValue(true)
    expect(lastEmitted(wrapper).map((r) => [r.leg, r.outsideZone])).toEqual([
      ['delivery', false],
      ['collection', false],
    ])
  })

  it('without map pricing the service is a call-me request from the start', async () => {
    const wrapper = await mount({ offer: { ...offer, mapPricing: false } })
    expect(wrapper.text()).toContain(sk.deliveryChoice.phoneOnlyNote)
    await wrapper.find('input[type="checkbox"]').setValue(true)
    expect(lastEmitted(wrapper).every((r) => r.outsideZone)).toBe(true)
  })

  it('commits the address to both legs on change, not on every keystroke', async () => {
    const wrapper = await mount({ modelValue: service({ address: '' }) })
    const input = wrapper.find('input[type="text"]')
    ;(input.element as HTMLInputElement).value = 'Nová 5, Bánovce'
    await input.trigger('input')
    expect(wrapper.emitted('update:modelValue')).toBeUndefined()
    await input.trigger('change')
    expect(lastEmitted(wrapper).map((r) => r.address)).toEqual([
      'Nová 5, Bánovce',
      'Nová 5, Bánovce',
    ])
  })

  it('shows the server price, the km and the address the map matched', async () => {
    const wrapper = await mount({
      modelValue: service(),
      quoted: {
        fee: { amount: 1800, currency: 'EUR' },
        distanceKm: 12,
        destinationLabel: 'Hlavná 1, Topoľčany, Slovensko',
        problem: null,
      },
    })
    const status = wrapper.find('[role="status"]').text()
    expect(status).toContain('Hlavná 1, Topoľčany, Slovensko')
    expect(status).toContain('12 km')
  })

  it('explains a too-distant address and offers the call', async () => {
    const wrapper = await mount({
      modelValue: service(),
      quoted: {
        fee: null,
        distanceKm: null,
        destinationLabel: null,
        problem: { code: 'DeliveryBeyondMaxDistanceError', distanceKm: 140, maxDistanceKm: 40 },
      },
    })
    expect(wrapper.find('[role="status"]').text()).toBe(
      sk.deliveryChoice.beyondMaxDistance.replace('{km}', '140').replace('{max}', '40'),
    )
    const callMe = wrapper.findAll('input[type="checkbox"]').at(-1)!
    await callMe.setValue(true)
    expect(lastEmitted(wrapper).every((r) => r.outsideZone)).toBe(true)
  })

  it('shows nothing when the service is not offered', async () => {
    const wrapper = await mount({ offer: { ...offer, offered: false } })
    expect(wrapper.find('section').exists()).toBe(false)
  })
})
