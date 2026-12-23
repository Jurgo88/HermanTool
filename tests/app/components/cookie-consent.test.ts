import { beforeEach, describe, expect, it } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import CookieConsent from '~/components/CookieConsent.vue'
import { sk } from '~/i18n/sk'

// D-98 (#385): the banner asks until the Visitor chooses; refusing is as
// easy as accepting; the choice is what the rest of the page reads.
describe('CookieConsent (D-98)', () => {
  beforeEach(() => {
    const { choice, restored, settingsOpen } = useConsent()
    choice.value = null
    restored.value = true
    settingsOpen.value = false
  })

  function button(wrapper: Awaited<ReturnType<typeof mountSuspended>>, text: string) {
    const found = wrapper.findAll('button').find((b) => b.text() === text)
    if (!found) throw new Error(`no button ${text}`)
    return found
  }

  it('shows accept and refuse side by side until a choice is made', async () => {
    const wrapper = await mountSuspended(CookieConsent)
    expect(wrapper.find('.cookie-consent').exists()).toBe(true)
    expect(button(wrapper, sk.cookieConsent.acceptAll).exists()).toBe(true)
    expect(button(wrapper, sk.cookieConsent.rejectAll).exists()).toBe(true)
  })

  it('records a refusal and stops asking', async () => {
    const wrapper = await mountSuspended(CookieConsent)
    await button(wrapper, sk.cookieConsent.rejectAll).trigger('click')

    expect(useConsent().allows('maps')).toBe(false)
    expect(useConsent().choice.value).not.toBeNull()
    expect(wrapper.find('.cookie-consent').exists()).toBe(false)
  })

  it('records acceptance of every category', async () => {
    const wrapper = await mountSuspended(CookieConsent)
    await button(wrapper, sk.cookieConsent.acceptAll).trigger('click')

    expect(useConsent().allows('maps')).toBe(true)
  })

  it('does not show before the stored choice has been read', async () => {
    useConsent().restored.value = false
    const wrapper = await mountSuspended(CookieConsent)
    expect(wrapper.find('.cookie-consent').exists()).toBe(false)
  })
})
