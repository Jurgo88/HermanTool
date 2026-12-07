import { describe, expect, it, vi } from 'vitest'
import { mountSuspended, registerEndpoint } from '@nuxt/test-utils/runtime'
import LateReturnSurcharge from '~/components/LateReturnSurcharge.vue'
import { sk } from '~/i18n/sk'

// S-10 (D-67, D-77; #289): the surcharge blocks Settlement until it is
// attested, PIN-gated, and then shows the attestation the server confirmed.
const AGREEMENT = 31
const URL = `/api/handover/rental-agreements/${AGREEMENT}/late-return`
const due = {
  lateMinutes: 25,
  startedHours: 1,
  amount: { amount: 500, currency: 'EUR' },
  capped: false,
}

let current: Record<string, unknown> | null = null
let posts = 0

registerEndpoint(URL, { method: 'GET', handler: () => ({ due, current }) })
registerEndpoint(URL, {
  method: 'POST',
  handler: () => {
    posts++
    current = {
      id: 1,
      amount: due.amount,
      method: 'cash',
      attestedAt: '2026-12-14T10:30:00.000Z',
      corrected: false,
    }
    return current
  },
})

describe('LateReturnSurcharge (S-10, D-77, #289)', () => {
  it('blocks Settlement, asks for the PIN, then unblocks on the confirmed attestation', async () => {
    const view = await mountSuspended(LateReturnSurcharge, {
      props: { rentalAgreementId: AGREEMENT },
    })
    await vi.waitFor(() => expect(view.text()).toContain(sk.lateReturn.attestAction))
    expect(view.emitted('status')!.at(-1)).toEqual([{ blocking: true }])

    view.find('form').element.dispatchEvent(new Event('submit'))
    await vi.waitFor(() => expect(view.find('input[type="password"]').exists()).toBe(true))
    const pin = view.find('input[type="password"]')
    await pin.setValue('1234')
    pin.element.closest('form')!.dispatchEvent(new Event('submit'))

    await vi.waitFor(() => expect(posts).toBe(1))
    await vi.waitFor(() => expect(view.emitted('status')!.at(-1)).toEqual([{ blocking: false }]))
    expect(view.text()).toContain(sk.onSitePayment.methods.cash)
  })
})
