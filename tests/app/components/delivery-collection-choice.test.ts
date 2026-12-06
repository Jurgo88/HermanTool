// S-03 Dovoz a odvoz (D-74, #268): one service, priced by the server from
// the road distance; this component shapes the request and shows the answer.
import { describe, expect, it } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { mountSuspended, registerEndpoint } from '@nuxt/test-utils/runtime'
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
  deliveryTimes: ['08:00', '08:30', '09:00', '09:30'],
}

const service = (patch: Partial<DeliveryRequestView> = {}): DeliveryRequestView[] =>
  (['delivery', 'collection'] as const).map((leg) => ({
    leg,
    requestedTime: null,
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

  it('starts both legs with no time chosen (D-75)', async () => {
    const wrapper = await mount({})
    await wrapper.find('input[type="checkbox"]').setValue(true)
    expect(lastEmitted(wrapper).map((r) => r.requestedTime)).toEqual([null, null])
  })

  it('offers the server times per leg and sets only that leg (D-75)', async () => {
    const wrapper = await mount({ modelValue: service() })
    const selects = wrapper.findAll('select')
    expect(selects).toHaveLength(2)
    // The placeholder, then the server's times, written the Slovak way.
    expect(selects[0]!.findAll('option').map((o) => o.text())).toEqual([
      sk.deliveryChoice.timePlaceholder,
      '8:00',
      '8:30',
      '9:00',
      '9:30',
    ])
    await selects[1]!.setValue('09:00')
    expect(lastEmitted(wrapper).map((r) => [r.leg, r.requestedTime])).toEqual([
      ['delivery', null],
      ['collection', '09:00'],
    ])
    expect(wrapper.text()).toContain(sk.deliveryChoice.timeNote)
  })

  it('asks for a missing time once errors are shown (D-75)', async () => {
    const wrapper = await mountSuspended(DeliveryCollectionChoice, {
      props: {
        offer,
        modelValue: service().map((r) =>
          r.leg === 'delivery' ? { ...r, requestedTime: '08:30' } : r,
        ),
        quoted: null,
        showErrors: true,
      },
    })
    expect(wrapper.findAll('[role="alert"]').map((a) => a.text())).toEqual([
      sk.deliveryChoice.timeRequiredError,
    ])
  })

  it('without map pricing the service is a call-me request from the start', async () => {
    const wrapper = await mount({ offer: { ...offer, mapPricing: false } })
    // The rate still shows; the km are confirmed by phone.
    expect(wrapper.text()).toContain('1,50')
    expect(wrapper.text()).toContain(sk.deliveryChoice.phoneConfirmNote)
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

  it('suggests full addresses while typing; Arrow and Enter pick one for both legs (#271)', async () => {
    const asked: string[] = []
    registerEndpoint('/api/public/address-suggestions', (event) => {
      asked.push(String(new URL(event.node.req.url ?? '', 'http://x').searchParams.get('q')))
      return { suggestions: ['Hlavná 1, Topoľčany', 'Hlavná 1, Nitra'] }
    })
    const wrapper = await mount({ modelValue: service({ address: '' }) })
    const input = wrapper.find('input[role="combobox"]')
    ;(input.element as HTMLInputElement).value = 'Hlavná 1'
    await input.trigger('input')
    await new Promise((resolve) => setTimeout(resolve, 350))
    await flushPromises()

    expect(asked).toEqual(['Hlavná 1'])
    const options = wrapper.findAll('[role="option"]')
    expect(options.map((o) => o.text())).toEqual(['Hlavná 1, Topoľčany', 'Hlavná 1, Nitra'])
    expect(input.attributes('aria-expanded')).toBe('true')

    // #274: the first suggestion is already completed inline, so one
    // ArrowDown moves to the second.
    await input.trigger('keydown', { key: 'ArrowDown' })
    await input.trigger('keydown', { key: 'Enter' })
    expect(lastEmitted(wrapper).map((r) => r.address)).toEqual([
      'Hlavná 1, Nitra',
      'Hlavná 1, Nitra',
    ])
    expect(wrapper.findAll('[role="option"]')).toHaveLength(0)
  })

  it('completes the address inside the field, with the added part selected (#274)', async () => {
    registerEndpoint('/api/public/address-suggestions', () => ({
      suggestions: ['Májová 10/12, Jacovce, Slovensko'],
    }))
    const wrapper = await mount({ modelValue: service({ address: '' }) })
    const input = wrapper.find('input[role="combobox"]')
    const el = input.element as HTMLInputElement
    el.value = 'majova 10'
    await input.trigger('input')
    await new Promise((resolve) => setTimeout(resolve, 350))
    await flushPromises()

    // The typed part takes the suggestion's spelling; the rest is selected.
    expect(el.value).toBe('Májová 10/12, Jacovce, Slovensko')
    expect([el.selectionStart, el.selectionEnd]).toEqual([9, el.value.length])

    // Escape drops the completion and gives back what was typed.
    await input.trigger('keydown', { key: 'Escape' })
    expect(el.value).toBe('majova 10')
  })

  it('never re-completes after Backspace', async () => {
    registerEndpoint('/api/public/address-suggestions', () => ({
      suggestions: ['Májová 10/12, Jacovce, Slovensko'],
    }))
    const wrapper = await mount({ modelValue: service({ address: '' }) })
    const input = wrapper.find('input[role="combobox"]')
    const el = input.element as HTMLInputElement
    el.value = 'Májová 1'
    el.dispatchEvent(new InputEvent('input', { inputType: 'deleteContentBackward' }))
    await new Promise((resolve) => setTimeout(resolve, 350))
    await flushPromises()
    expect(el.value).toBe('Májová 1')
  })

  it('asks for no suggestions without map pricing or under 3 characters', async () => {
    const wrapper = await mount({
      offer: { ...offer, mapPricing: false },
      modelValue: service({ address: '', outsideZone: true }),
    })
    const input = wrapper.find('input[role="combobox"]')
    ;(input.element as HTMLInputElement).value = 'Hlavná 1'
    await input.trigger('input')
    await new Promise((resolve) => setTimeout(resolve, 350))
    await flushPromises()
    expect(wrapper.findAll('[role="option"]')).toHaveLength(0)
  })

  it('completes at once from the suggestions in hand while typing on (#276)', async () => {
    let asked = 0
    registerEndpoint('/api/public/address-suggestions', () => {
      asked++
      return { suggestions: ['Májová 9/10, Jacovce, Slovensko'] }
    })
    const wrapper = await mount({ modelValue: service({ address: '' }) })
    const input = wrapper.find('input[role="combobox"]')
    const el = input.element as HTMLInputElement
    el.value = 'Májová'
    await input.trigger('input')
    await new Promise((resolve) => setTimeout(resolve, 250))
    await flushPromises()
    expect(asked).toBe(1)

    // Typing on in line with a suggestion completes before any new answer.
    el.value = 'Májová 1'
    await input.trigger('input')
    await flushPromises()
    expect(el.value).toBe('Májová 10, Jacovce, Slovensko')
    expect(el.value.slice(el.selectionStart!, el.selectionEnd!)).toBe('0, Jacovce, Slovensko')
    expect(asked).toBe(1)
  })
})
