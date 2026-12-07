// S-27 (D-67, D-76; #287): opening hours, buffer and minimum, sent as
// "HH:MM" and minutes.
import { describe, expect, it } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { mountSuspended, registerEndpoint } from '@nuxt/test-utils/runtime'
import { readBody } from 'h3'
import HourlyRentalSettings from '~/components/HourlyRentalSettings.vue'
import { sk } from '~/i18n/sk'

const clockOptions = Array.from(
  { length: 49 },
  (_, i) => `${String(Math.floor(i / 2)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`,
)
const weekday = { open: '07:00', close: '17:00' }
const openingHours = {
  '1': weekday,
  '2': weekday,
  '3': weekday,
  '4': weekday,
  '5': weekday,
  '6': { open: '08:00', close: '12:00' },
  '7': null,
}

describe('HourlyRentalSettings (S-27, D-67, #287)', () => {
  it('shows the hours in force and sends them back with the buffer and the minimum', async () => {
    let sent: unknown = null
    registerEndpoint('/api/admin/settings/hourly-rental', {
      method: 'PUT',
      handler: async (event) => {
        sent = await readBody(event)
        return {}
      },
    })
    const wrapper = await mountSuspended(HourlyRentalSettings, {
      props: { openingHours, bufferMinutes: 30, minMinutes: 60, clockOptions },
    })
    expect(wrapper.text()).toContain(sk.adminSettings.closed) // Sunday
    const checkboxes = wrapper.findAll('input[type="checkbox"]')
    expect(checkboxes.map((c) => (c.element as HTMLInputElement).checked)).toEqual([
      true,
      true,
      true,
      true,
      true,
      true,
      false,
    ])

    // Open Sunday 9:00–12:00, then save.
    await checkboxes[6]!.setValue(true)
    const sunday = wrapper
      .findAll('select')
      .filter((s) => s.attributes('aria-label')?.startsWith('Nedeľa'))
    await sunday[0]!.setValue('09:00')
    await sunday[1]!.setValue('12:00')
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    await new Promise((resolve) => setTimeout(resolve, 0))
    await flushPromises()

    expect(sent).toEqual({
      openingHours: { ...openingHours, '7': { open: '09:00', close: '12:00' } },
      bufferMinutes: 30,
      minMinutes: 60,
    })
    expect(wrapper.text()).toContain(sk.adminSettings.saved)
  })

  it('refuses a day that closes before it opens', async () => {
    const wrapper = await mountSuspended(HourlyRentalSettings, {
      props: { openingHours, bufferMinutes: 30, minMinutes: 60, clockOptions },
    })
    const monday = wrapper
      .findAll('select')
      .filter((s) => s.attributes('aria-label')?.startsWith('Pondelok'))
    await monday[1]!.setValue('06:00')
    expect(wrapper.text()).toContain(sk.adminSettings.hourlyInvalid)
    expect(wrapper.find('button[type="submit"]').attributes('disabled')).toBeDefined()
  })
})
