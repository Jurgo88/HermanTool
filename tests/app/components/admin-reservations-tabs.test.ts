import { describe, expect, it } from 'vitest'
import { mountSuspended, registerEndpoint } from '@nuxt/test-utils/runtime'
import ReservationsPage from '~/pages/admin/reservations.vue'
import { sk } from '~/i18n/sk'

// Rezervácie (D-90, #356): one menu entry, five tabs. Dnes, Oneskorené and
// Neprevzaté read the same day view as S-32 and the counter — no second logic.
const person = { assetTypeName: 'Vibračná doska', customerName: 'Peter', customerPhone: '+421911000000' }

registerEndpoint('/api/admin/today', () => ({
  plan: [
    { key: 'pickup-1', kind: 'pickup', time: '08:30', subject: 'Píla', customerName: 'Jana', note: null },
    { key: 'return-2', kind: 'return', time: '14:00', subject: 'Hmla', customerName: 'Lucia', note: null },
    { key: 'leg-3', kind: 'delivery', time: '10:00', subject: 'Hlavná 1', customerName: 'Marek', note: null },
  ],
  overdue: [
    {
      reservationId: 5,
      assetId: 90,
      period: { startDay: '2026-12-14', endDay: '2026-12-15' },
      daysOverdue: 1,
      lateMinutes: null,
      shortfallDay: null,
      ...person,
    },
  ],
  noShows: [],
  deliveries: [{}],
}))
registerEndpoint('/api/admin/reservations', () => ({
  today: '2026-12-16',
  fromDay: '2026-12-16',
  toDay: '2027-01-15',
  truncated: false,
  groups: [],
}))

const tabTexts = (page: Awaited<ReturnType<typeof mountSuspended>>) =>
  page.findAll('[role="tab"]').map((tab) => tab.text().replace(/\s+/g, ' '))

describe('Rezervácie tabs (D-90)', () => {
  it('opens on Dnes, with counts where work waits', async () => {
    const page = await mountSuspended(ReservationsPage, { route: '/admin/reservations' })

    expect(tabTexts(page)).toEqual(['Dnes 3', 'Všetky', 'Dovozy 1', 'Oneskorené 1', 'Neprevzaté'])
    expect(page.find('[aria-selected="true"]').text()).toContain('Dnes')
    const actions = page.findAll('tbody a').map((a) => [a.text(), a.attributes('href')])
    expect(actions).toEqual([
      [sk.adminReservations.handOutAction, '/admin/counter'],
      [sk.adminReservations.takeBackAction, '/admin/counter'],
      [sk.adminReservations.detailAction, '/admin/reservations?tab=deliveries'],
    ])
  })

  it('fills the Oneskorené count red, spoken with its tab for a reader (D-91)', async () => {
    const page = await mountSuspended(ReservationsPage, { route: '/admin/reservations' })
    const count = page.find('.status-pill--danger.status-pill--solid')

    expect(count.text()).toBe('1')
    expect(count.attributes('aria-label')).toBe('Oneskorené, 1')
  })

  it('lists Overdue with the Customer to call and the unit to open', async () => {
    const page = await mountSuspended(ReservationsPage, {
      route: '/admin/reservations?tab=overdue',
    })

    const cells = page.findAll('tbody td').map((td) => td.text())
    expect(cells[1]).toContain('Peter')
    expect(cells[1]).toContain('+421911000000')
    expect(cells.slice(2, 4)).toEqual(['Vibračná doska', '1 deň po termíne'])
    expect(page.find('tbody .status-pill--danger').exists()).toBe(true)
    const hrefs = page.findAll('tbody a').map((a) => a.attributes('href'))
    expect(hrefs).toEqual(['tel:+421911000000', '/admin/counter/assets/90'])
  })

  it('opens an older S-30 filter link on Všetky', async () => {
    const page = await mountSuspended(ReservationsPage, {
      route: '/admin/reservations?window=current',
    })

    expect(page.find('[aria-selected="true"]').text()).toContain('Všetky')
    expect(page.find(`form[aria-label="${sk.adminReservations.filtersHeading}"]`).exists()).toBe(true)
  })
})
