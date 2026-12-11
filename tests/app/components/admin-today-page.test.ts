import { describe, expect, it } from 'vitest'
import { mountSuspended, registerEndpoint } from '@nuxt/test-utils/runtime'
import TodayPage from '~/pages/admin/index.vue'

// S-31 Dnes (D-79, #316): read-only, every block links to where work is done.
const person = {
  assetTypeName: 'Vŕtacie kladivo',
  customerName: 'Jana',
  customerPhone: '+421900000000',
}

const quietDay = {
  today: '2026-03-10',
  tomorrow: '2026-03-11',
  alerts: { failingJobs: [], backupNeverRan: false, erasureStale: false },
  overdue: [],
  pickups: [],
  returns: [],
  noShows: [],
  deliveries: [],
  tomorrowPickups: [],
  tomorrowDeliveries: [],
}

const busyDay = {
  ...quietDay,
  alerts: { failingJobs: ['expiry_sweep'], backupNeverRan: false, erasureStale: true },
  overdue: [
    {
      reservationId: 5,
      assetId: 90,
      period: { startDay: '2026-03-05', endDay: '2026-03-07' },
      daysOverdue: 3,
      lateMinutes: null,
      shortfallDay: null,
      ...person,
    },
  ],
  pickups: [
    {
      reservationId: 1,
      period: { startDay: '2026-03-10', endDay: '2026-03-12' },
      viaDelivery: true,
      ...person,
    },
  ],
  noShows: [
    { reservationId: 2, period: { startDay: '2026-03-08', endDay: '2026-03-12' }, ...person },
  ],
  deliveries: [
    {
      deliveryId: 7,
      leg: 'delivery',
      requestedTime: '09:30',
      timeWindow: 'morning',
      address: 'Hlavná 1',
      municipality: 'Jacovce',
      customerName: 'Jana',
      customerPhone: '+421900000000',
      needsPrice: true,
      feeToAttest: false,
    },
  ],
}

describe('S-31 Dnes page (D-79)', () => {
  it('on a quiet day says nothing is waiting and shows no empty blocks', async () => {
    registerEndpoint('/api/admin/today', () => quietDay)
    const page = await mountSuspended(TodayPage)

    expect(page.text()).toContain('Dnes už nič nečaká.')
    expect(page.find('#today-alerts').exists()).toBe(false)
    expect(page.find('#today-overdue').exists()).toBe(false)
    expect(page.find('#today-noshows').exists()).toBe(false)
    expect(page.find('#today-deliveries').exists()).toBe(false)
    expect(page.text()).toContain('Na zajtra zatiaľ nič.')
  })

  it('shows each block with a link to the screen where the work is done', async () => {
    registerEndpoint('/api/admin/today', () => busyDay)
    const page = await mountSuspended(TodayPage)
    const hrefs = page.findAll('a').map((a) => a.attributes('href'))

    expect(page.text()).toContain('Výmaz identifikačných dokladov už dlho neprebehol.')
    expect(page.text()).toContain('Zlyháva úloha: Kontrola vypršaných rezervácií')
    expect(page.text()).toContain('3 dni po termíne')
    expect(page.text()).toContain('s dovozom')
    expect(page.text()).toContain('bez ceny')
    expect(hrefs).toEqual(
      expect.arrayContaining([
        '/admin/status',
        '/admin/counter/assets/90',
        '/admin/counter',
        '/admin/counter/no-shows',
        '/admin/delivery',
        'tel:+421900000000',
      ]),
    )
  })

  it('has no control that changes state — links only', async () => {
    registerEndpoint('/api/admin/today', () => busyDay)
    const page = await mountSuspended(TodayPage)

    expect(page.findAll('button')).toHaveLength(0)
    expect(page.findAll('form')).toHaveLength(0)
  })
})
