// S-02 hourly picker (D-67, D-76; #288): shows the server's start and end
// times and emits the pick; computes no time.
import { describe, expect, it } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { mountSuspended, registerEndpoint } from '@nuxt/test-utils/runtime'
import HourlyTimePicker from '~/components/HourlyTimePicker.vue'
import { sk } from '~/i18n/sk'

const times = {
  offered: true,
  hourlyRate: { amount: 600, currency: 'EUR' },
  openingHours: { open: '07:00', close: '17:00' },
  minMinutes: 60,
  starts: [
    { start: '07:00', ends: ['08:00', '08:30'] },
    { start: '13:00', ends: ['14:00', '15:00', '16:00'] },
  ],
}

describe('HourlyTimePicker (S-02, D-67, #288)', () => {
  it('lists the free starts, then the ends of the picked start, and emits the pick', async () => {
    registerEndpoint('/api/public/asset-types/5/intra-day-times', () => times)
    const wrapper = await mountSuspended(HourlyTimePicker, {
      props: { assetTypeId: 5, day: '2026-12-14', startTime: null, endTime: null },
    })
    await flushPromises()
    const chips = () => wrapper.findAll('button').map((b) => b.text())
    expect(chips()).toEqual(['7:00', '13:00'])
    expect(wrapper.text()).toContain('Otvorené 7:00 – 17:00')

    await wrapper.findAll('button')[1]!.trigger('click')
    // The shortest end comes with the start.
    expect(wrapper.emitted('change')!.at(-1)).toEqual([{ startTime: '13:00', endTime: '14:00' }])

    await wrapper.setProps({ startTime: '13:00', endTime: '14:00' })
    expect(chips()).toEqual(['7:00', '13:00', '14:00', '15:00', '16:00'])
    await wrapper.findAll('button')[4]!.trigger('click')
    expect(wrapper.emitted('change')!.at(-1)).toEqual([{ startTime: '13:00', endTime: '16:00' }])
  })

  it('says when the day is closed or has no free time', async () => {
    registerEndpoint('/api/public/asset-types/6/intra-day-times', () => ({
      ...times,
      openingHours: null,
      starts: [],
    }))
    registerEndpoint('/api/public/asset-types/7/intra-day-times', () => ({ ...times, starts: [] }))
    const closed = await mountSuspended(HourlyTimePicker, {
      props: { assetTypeId: 6, day: '2026-12-20', startTime: null, endTime: null },
    })
    const full = await mountSuspended(HourlyTimePicker, {
      props: { assetTypeId: 7, day: '2026-12-14', startTime: null, endTime: null },
    })
    await flushPromises()
    expect(closed.text()).toContain(sk.hourlyPicker.closed)
    expect(full.text()).toContain(sk.hourlyPicker.noTimes)
  })
})
