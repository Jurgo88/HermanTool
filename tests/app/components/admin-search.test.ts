import { describe, expect, it } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { mountSuspended, registerEndpoint } from '@nuxt/test-utils/runtime'
import AdminSearch from '~/components/AdminSearch.vue'

// C-30 (#318): the admin quick search dialog.
const found = {
  reservationGroups: [
    {
      reservationGroupId: 42,
      customerName: 'Ján Novák',
      customerPhone: '+421900111222',
      firstDay: '2026-12-10',
      lastDay: '2026-12-12',
      listFrom: '2026-12-10',
      listTo: '2026-12-12',
      assetTypeNames: ['Vŕtacie kladivo'],
    },
  ],
  assets: [
    { assetId: 5, tagCode: 'HT-0005', assetTypeName: 'Vŕtacie kladivo', status: 'rentable' },
  ],
  assetTypes: [{ assetTypeId: 3, name: 'Vŕtacie kladivo' }],
}

async function openWith(q: string) {
  registerEndpoint('/api/admin/search', () => found)
  const search = await mountSuspended(AdminSearch)
  useAdminSearch().show()
  await flushPromises()
  await search.find('input[role="combobox"]').setValue(q)
  await new Promise((resolve) => setTimeout(resolve, 260))
  await flushPromises()
  return search
}

describe('AdminSearch (C-30, #318)', () => {
  it('asks for two characters before searching', async () => {
    const search = await openWith('j')
    expect(search.text()).toContain('Zadajte aspoň 2 znaky.')
    expect(search.findAll('[role="option"]')).toHaveLength(0)
  })

  it('lists results in groups, each pointing to the screen that shows it', async () => {
    const search = await openWith('novák')
    const options = search.findAll('[role="option"]')

    expect(search.text()).toContain('Rezervácie')
    expect(search.text()).toContain('Kusy')
    expect(search.text()).toContain('Náradie')
    expect(options).toHaveLength(3)
    expect(options[0]!.text()).toContain('Ján Novák · rezervácia č. 42')
    expect(options[1]!.text()).toContain('HT-0005 — Vŕtacie kladivo')
    expect(options[1]!.text()).toContain('na prenájom')
  })

  it('moves the active option with the arrow keys (combobox)', async () => {
    const search = await openWith('novák')
    const input = search.find('input[role="combobox"]')

    expect(input.attributes('aria-expanded')).toBe('true')
    const first = input.attributes('aria-activedescendant')
    await input.trigger('keydown', { key: 'ArrowDown' })
    expect(input.attributes('aria-activedescendant')).not.toBe(first)
    expect(search.findAll('[aria-selected="true"]')).toHaveLength(1)
  })
})
