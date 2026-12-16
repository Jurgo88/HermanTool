import { describe, expect, it, vi } from 'vitest'
import { mountSuspended, registerEndpoint } from '@nuxt/test-utils/runtime'
import TodayPage from '~/pages/admin/index.vue'

// S-32 Prehľad (D-89, #355; was S-31 Dnes, D-79, #316): read-only, every
// item links to where the work is done.
const person = {
  assetTypeName: 'Vŕtacie kladivo',
  customerName: 'Jana',
  customerPhone: '+421900000000',
}

const quietDay = {
  today: '2026-03-10',
  tomorrow: '2026-03-11',
  partOfDay: 'morning',
  catalog: { poolEmptyCount: 0, poolEmptySample: [], toLabelCount: 0 },
  plan: [],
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
  catalog: { poolEmptyCount: 21, poolEmptySample: ['Odvlhčovač', 'Píla', 'Brúska'], toLabelCount: 4 },
  plan: [
    {
      key: 'pickup-1',
      kind: 'pickup',
      time: null,
      subject: 'Vŕtacie kladivo',
      customerName: 'Jana',
      note: 'viaDelivery',
    },
    {
      key: 'leg-7',
      kind: 'delivery',
      time: '09:30',
      subject: 'Hlavná 1, Jacovce',
      customerName: 'Jana',
      note: 'needsPrice',
    },
  ],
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

describe('S-32 Prehľad page (D-89)', () => {
  it('on a quiet day says all is well and nothing is waiting', async () => {
    registerEndpoint('/api/admin/today', () => quietDay)
    const page = await mountSuspended(TodayPage)

    expect(page.find('h1').text()).toContain('Dobré ráno')
    expect(page.text()).toContain('Všetko v poriadku ✓')
    expect(page.findAll('.overview__todo-row')).toHaveLength(0)
    expect(page.text()).toContain('Dnes už nič nečaká.')
    expect(page.findAll('.overview__tile-count').map((c) => c.text())).toEqual(['0', '0', '0'])
    expect(page.text()).toContain('Na zajtra zatiaľ nič.')
  })

  it('lists only what needs doing, with the Náradie section first in line (D-88)', async () => {
    registerEndpoint('/api/admin/today', () => busyDay)
    const page = await mountSuspended(TodayPage)

    expect(page.text()).toContain('21 náradí nemá žiadny kus na prenájom')
    expect(page.text()).toContain('Napr. Odvlhčovač, Píla, Brúska…')
    expect(page.text()).toContain('4 kusy čakajú na štítok')
    // Two job alerts, two Náradie items, one Overdue, one NoShow — in words.
    expect(page.find('.overview__todo-count').text()).toBe('6 vecí')
    const hrefs = page.findAll('a').map((a) => a.attributes('href'))
    expect(hrefs).toEqual(
      expect.arrayContaining(['/admin/naradie?show=poolEmpty', '/admin/naradie?show=toLabel']),
    )
  })

  it('plans the day in the server’s order, day rentals as „Počas dňa“', async () => {
    registerEndpoint('/api/admin/today', () => busyDay)
    const page = await mountSuspended(TodayPage)
    const rows = page.findAll('tbody tr').map((row) => row.findAll('td').map((td) => td.text()))

    expect(rows).toEqual([
      ['Počas dňa', 'Výdaj', 'Vŕtacie kladivo', 'Jana', 's dovozom'],
      ['9:30', 'Dovoz', 'Hlavná 1, Jacovce', 'Jana', 'bez ceny'],
    ])
  })

  it('shows each block with a link to the screen where the work is done', async () => {
    registerEndpoint('/api/admin/today', () => busyDay)
    const page = await mountSuspended(TodayPage)
    const hrefs = page.findAll('a').map((a) => a.attributes('href'))

    expect(page.text()).toContain('Výmaz identifikačných dokladov už dlho neprebehol.')
    expect(page.text()).toContain('Zlyháva úloha: Kontrola vypršaných rezervácií')
    expect(page.text()).toContain('3 dni po termíne')
    expect(hrefs).toEqual(
      expect.arrayContaining([
        '/admin/status',
        '/admin/counter/assets/90',
        '/admin/reservations?tab=today',
        '/admin/reservations?tab=deliveries',
        'tel:+421900000000',
      ]),
    )
  })

  // D-92: the one action here is resolving a NoShow — in a dialog, which
  // writes only once the Operator confirms; the row leaves once the server did.
  it('resolves a NoShow through its dialog, then reads the day again', async () => {
    const posted: unknown[] = []
    let day: typeof busyDay = { ...busyDay, noShows: busyDay.noShows.map((n) => ({ ...n, canCancel: true })) }
    registerEndpoint('/api/admin/today', () => day)
    registerEndpoint('/api/admin/reservations/2/no-show-resolution', {
      method: 'POST',
      handler: async (event) => {
        const { readBody } = await import('h3')
        posted.push(await readBody(event))
        day = { ...busyDay, noShows: [] }
        return { outcome: 'cancelled' }
      },
    })
    const page = await mountSuspended(TodayPage)
    expect(page.findAll('form')).toHaveLength(0)

    const resolve = page.findAll('button').find((b) => b.text() === 'Vyriešiť')!
    await resolve.trigger('click')
    const dialog = page.find('.no-show-resolve__form')
    await dialog.find('input[value="cancelled"]').setValue(true)
    await dialog.find('textarea').setValue('Nedvíha, nepríde.')
    expect(dialog.find('button[type="submit"]').text()).toBe('Zrušiť rezerváciu')
    await dialog.trigger('submit')

    await vi.waitFor(() =>
      expect(posted).toEqual([{ outcome: 'cancelled', note: 'Nedvíha, nepríde.' }]),
    )
    await vi.waitFor(() => expect(page.text()).not.toContain('Neprevzaté'))
  })

  it('offers only „Príde neskôr“ when the NoShow was paid (D-92, OQ #1)', async () => {
    registerEndpoint('/api/admin/today', () => ({
      ...busyDay,
      noShows: busyDay.noShows.map((n) => ({ ...n, canCancel: false })),
    }))
    const page = await mountSuspended(TodayPage)

    await page.findAll('button').find((b) => b.text() === 'Vyriešiť')!.trigger('click')
    const dialog = page.find('.no-show-resolve__form')
    expect(dialog.find('input[value="cancelled"]').exists()).toBe(false)
    expect(dialog.text()).toContain('Táto bola zaplatená')
  })
})
