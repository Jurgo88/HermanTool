import { describe, expect, it } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { readBody } from 'h3'
import { mountSuspended, registerEndpoint } from '@nuxt/test-utils/runtime'
import DeliveryPage from '~/components/AdminDeliverySchedule.vue'

// S-29, D-80 (#321): the Operator records the phone call D-75 asks for.
const zone = {
  municipalities: [],
  flatFee: null,
  perKmRate: { amount: 150, currency: 'EUR' },
  originAddress: 'Májová 103, 956 21 Jacovce',
  maxDistanceKm: null,
  mapPricing: true,
}

const leg = (overrides: Record<string, unknown> = {}) => ({
  deliveryId: 7,
  reservationGroupId: 1,
  leg: 'delivery',
  day: '2026-03-10',
  timeWindow: 'morning',
  confirmed: true,
  requestedTime: '09:30',
  phoneConfirmation: null,
  effectiveTime: '09:30',
  outsideZone: false,
  municipality: null,
  address: 'Hlavná 1, Topoľčany',
  fee: { amount: 1800, currency: 'EUR' },
  distanceKm: 12,
  feeAttested: false,
  feePayment: null,
  customerName: 'Jana',
  customerPhone: '+421900000000',
  ...overrides,
})

function serve(legs: unknown[]) {
  registerEndpoint('/api/admin/delivery/zone', () => zone)
  registerEndpoint('/api/admin/delivery/schedule', () => ({
    times: ['09:00', '09:30', '10:00', '10:30'],
    fromDay: '2026-03-10',
    legs,
  }))
}

describe('S-29 phone confirmation (D-80, #321)', () => {
  it('records the call with the agreed time, straight from the form (no PIN step)', async () => {
    serve([leg()])
    const posted: unknown[] = []
    registerEndpoint('/api/admin/delivery/7/phone-confirmation', {
      method: 'POST',
      handler: async (event) => {
        posted.push(await readBody(event))
        return { id: 1 }
      },
    })
    const page = await mountSuspended(DeliveryPage)

    expect(page.text()).toContain('Čas zatiaľ nie je potvrdený telefonicky.')
    const form = page.findAll('form').find((f) => f.text().includes('Potvrdené telefonicky'))!
    await form.find('select').setValue('10:30')
    await form.trigger('submit')
    await flushPromises()

    expect(posted).toEqual([{ agreedTime: '10:30' }])
  })

  it('sends null when the requested time stands', async () => {
    serve([leg()])
    const posted: unknown[] = []
    registerEndpoint('/api/admin/delivery/7/phone-confirmation', {
      method: 'POST',
      handler: async (event) => {
        posted.push(await readBody(event))
        return { id: 1 }
      },
    })
    const page = await mountSuspended(DeliveryPage)
    const form = page.findAll('form').find((f) => f.text().includes('Potvrdené telefonicky'))!
    await form.trigger('submit')
    await flushPromises()

    expect(posted).toEqual([{ agreedTime: null }])
  })

  it('shows the agreed time in the heading and keeps the original request visible', async () => {
    serve([
      leg({
        phoneConfirmation: { agreedTime: '10:30', confirmedAt: '2026-03-09T09:15:00Z' },
        effectiveTime: '10:30',
      }),
    ])
    const page = await mountSuspended(DeliveryPage)

    expect(page.text()).toContain('o 10:30 (dohodnuté telefonicky)')
    expect(page.text()).toContain('Zákazník pôvodne žiadal 9:30.')
    expect(page.text()).toContain('Zmeniť dohodnutý čas')
  })
})
