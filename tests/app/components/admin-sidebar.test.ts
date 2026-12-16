import { describe, expect, it } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { mountSuspended, registerEndpoint } from '@nuxt/test-utils/runtime'
import AdminSidebar from '~/components/AdminSidebar.vue'

// C-31 (S-23, #317): the admin sidebar from 1280 px.
async function mountWith(attention: unknown) {
  registerEndpoint('/api/admin/attention', () => attention)
  useOperatorMe().displayName.value = 'Juraj Paluš'
  useState('admin-attention-fetched-at').value = 0
  const sidebar = await mountSuspended(AdminSidebar, { route: '/admin/reservations' })
  await flushPromises()
  return sidebar
}

const quiet = {
  counter: { pickups: 0, returns: 0, overdue: 0 },
  delivery: { unpriced: 0, feeToAttest: 0, toCall: 0 },
  systemNeedsAttention: false,
}

describe('AdminSidebar (C-31, #317)', () => {
  it('groups every admin section by purpose, with the Operator, PIN and logout', async () => {
    const sidebar = await mountWith(quiet)
    const headings = sidebar.findAll('h2').map((h) => h.text())

    expect(headings).toEqual(['Prevádzka', 'Ponuka', 'Prehľady', 'Systém'])
    const hrefs = sidebar.findAll('nav a').map((a) => a.attributes('href'))
    expect(hrefs).toEqual([
      '/admin',
      '/admin/reservations',
      '/admin/naradie',
      '/admin/statistics',
      '/admin/settings',
      '/admin/status',
    ])
    expect(sidebar.text()).toContain('Juraj Paluš')
    expect(sidebar.text()).toContain('Môj PIN')
    expect(sidebar.text()).toContain('Odhlásiť sa')
  })

  it('shows the counts where work waits, spelled out for a screen reader', async () => {
    const sidebar = await mountWith({
      counter: { pickups: 2, returns: 1, overdue: 1 },
      delivery: { unpriced: 1, feeToAttest: 0, toCall: 2 },
      systemNeedsAttention: true,
    })

    const counter = sidebar.find('.admin-sidebar__counter')
    expect(counter.attributes('aria-label')).toBe('Pult, dnes 3, po termíne 1')
    // D-90: Delivery work waits under Rezervácie.
    const reservations = sidebar
      .findAll('nav a')
      .find((a) => a.attributes('href') === '/admin/reservations')!
    expect(reservations.attributes('aria-label')).toBe('Rezervácie, čaká 3')
    const status = sidebar.findAll('nav a').find((a) => a.attributes('href') === '/admin/status')!
    expect(status.text()).toContain('Problém')
  })
})
