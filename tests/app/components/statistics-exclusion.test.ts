import { describe, expect, it, vi } from 'vitest'
import { mountSuspended, registerEndpoint } from '@nuxt/test-utils/runtime'
import AdminReservationList from '~/components/AdminReservationList.vue'
import { sk } from '~/i18n/sk'

// D-94 (C-38): a ReservationGroup kept out of Štatistiky from the Všetky
// list — through a dialog that writes only once confirmed, the mark shown
// once the server confirmed it, and put back with one click.
const group = (excludedFromStatistics: boolean) => ({
  reservationGroupId: 59,
  paymentMethod: 'on_site',
  hasDelivery: false,
  customer: { id: 1, name: 'Ivan', phone: null },
  excludedFromStatistics,
  reservations: [
    {
      reservationId: 70,
      assetTypeName: 'Vibračná doska',
      period: { startDay: '2026-12-07', endDay: '2026-12-08' },
      state: 'confirmed',
      pendingExpiresAt: null,
      possession: 'returned',
      rentalAgreementId: 3,
      pickupToday: false,
    },
  ],
})

const listWith = (excluded: boolean) => ({
  today: '2026-12-16',
  fromDay: '2026-12-01',
  toDay: '2026-12-16',
  truncated: false,
  groups: [group(excluded)],
})

const buttonNamed = (page: Awaited<ReturnType<typeof mountSuspended>>, text: string) =>
  page.findAll('button').find((b) => b.text() === text)

describe('Mimo štatistík (D-94)', () => {
  it('keeps a group out through the dialog, then shows the mark', async () => {
    const posted: unknown[] = []
    registerEndpoint('/api/admin/reservations', () => listWith(false))
    registerEndpoint('/api/admin/reservation-groups/59/statistics-exclusion', {
      method: 'POST',
      handler: async (event) => {
        const { readBody } = await import('h3')
        posted.push(await readBody(event))
        return { reservationGroupId: 59, excluded: true }
      },
    })
    const page = await mountSuspended(AdminReservationList)
    expect(page.text()).not.toContain(sk.adminReservations.excludedBadge)

    await page.find('.row-menu__trigger').trigger('click')
    expect(page.find('.row-menu__trigger').attributes('aria-expanded')).toBe('true')
    await buttonNamed(page, sk.adminReservations.excludeShort)!.trigger('click')
    const dialog = page.find('.statistics-exclusion__form')
    expect(dialog.text()).toContain('Vibračná doska')
    await dialog.find('textarea').setValue('Testovacia rezervácia.')
    expect(posted).toEqual([])
    await dialog.trigger('submit')

    await vi.waitFor(() =>
      expect(posted).toEqual([{ excluded: true, note: 'Testovacia rezervácia.' }]),
    )
    await vi.waitFor(() => expect(page.text()).toContain(sk.adminReservations.excludedBadge))
    expect(buttonNamed(page, sk.adminReservations.includeShort)).toBeDefined()
    expect(page.find('.row-menu__trigger').attributes('aria-label')).toBe('Ďalšie akcie – Ivan')
  })

  it('puts a group back with one click', async () => {
    const posted: unknown[] = []
    registerEndpoint('/api/admin/reservations', () => listWith(true))
    registerEndpoint('/api/admin/reservation-groups/59/statistics-exclusion', {
      method: 'POST',
      handler: async (event) => {
        const { readBody } = await import('h3')
        posted.push(await readBody(event))
        return { reservationGroupId: 59, excluded: false }
      },
    })
    const page = await mountSuspended(AdminReservationList)
    expect(page.text()).toContain(sk.adminReservations.excludedBadge)

    await page.find('.row-menu__trigger').trigger('click')
    await buttonNamed(page, sk.adminReservations.includeShort)!.trigger('click')

    await vi.waitFor(() => expect(posted).toEqual([{ excluded: false, note: '' }]))
    await vi.waitFor(() => expect(page.text()).not.toContain(sk.adminReservations.excludedBadge))
  })
})
