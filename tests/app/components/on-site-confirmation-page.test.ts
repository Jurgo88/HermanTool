import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { mountSuspended, registerEndpoint } from '@nuxt/test-utils/runtime'
import ConfirmPage from '~/pages/reservations/confirm/[token].vue'

// S-26, D-83: opening the e-mailed link confirms the on-site
// ReservationGroup without a second click; the button is the fallback.

async function settle() {
  for (let i = 0; i < 10; i++) {
    await new Promise((resolve) => setTimeout(resolve, 20))
    await flushPromises()
  }
}

function setWebdriver(value: boolean) {
  Object.defineProperty(navigator, 'webdriver', { value, configurable: true })
}

// The test DOM reports itself as automated; a real browser does not.
beforeEach(() => setWebdriver(false))
afterEach(() => setWebdriver(false))

describe('S-26 on-site confirmation page (D-83)', () => {
  it('confirms on open, with no click, and says so', async () => {
    let posts = 0
    registerEndpoint('/api/public/on-site-confirmation/tok-open', {
      method: 'POST',
      handler: () => {
        posts++
        return { confirmed: true, alreadyConfirmed: false }
      },
    })
    const page = await mountSuspended(ConfirmPage, { route: '/reservations/confirm/tok-open' })
    await settle()

    expect(posts).toBe(1)
    expect(page.text()).toContain('Rezervácia je potvrdená')
    expect(page.text()).toContain('Potvrdenie s prehľadom vám príde e-mailom')
  })

  it('tells a Customer who opens the link again that it is already confirmed', async () => {
    registerEndpoint('/api/public/on-site-confirmation/tok-again', {
      method: 'POST',
      handler: () => ({ confirmed: true, alreadyConfirmed: true }),
    })
    const page = await mountSuspended(ConfirmPage, { route: '/reservations/confirm/tok-again' })
    await settle()

    expect(page.text()).toContain('Táto rezervácia už je potvrdená')
  })

  it('on an error shows the mapped message and a retry button that confirms', async () => {
    let fail = true
    registerEndpoint('/api/public/on-site-confirmation/tok-retry', {
      method: 'POST',
      handler: () => {
        if (fail) {
          throw createError({
            statusCode: 409,
            data: { code: 'ReservationGroupReacquireFailedError' },
          })
        }
        return { confirmed: true, alreadyConfirmed: false }
      },
    })
    const page = await mountSuspended(ConfirmPage, { route: '/reservations/confirm/tok-retry' })
    await settle()

    expect(page.text()).not.toContain('Rezervácia je potvrdená')
    const retry = page.find('button')
    expect(retry.text()).toBe('Skúsiť znova')

    fail = false
    await retry.trigger('click')
    await settle()
    expect(page.text()).toContain('Rezervácia je potvrdená')
  })

  it('does not confirm on open in an automated browser; the button does', async () => {
    setWebdriver(true)
    let posts = 0
    registerEndpoint('/api/public/on-site-confirmation/tok-bot', {
      method: 'POST',
      handler: () => {
        posts++
        return { confirmed: true, alreadyConfirmed: false }
      },
    })
    const page = await mountSuspended(ConfirmPage, { route: '/reservations/confirm/tok-bot' })
    await settle()

    expect(posts).toBe(0)
    const button = page.find('button')
    expect(button.text()).toBe('Potvrdiť rezerváciu')
    await button.trigger('click')
    await settle()
    expect(posts).toBe(1)
  })
})
