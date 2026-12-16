import { describe, expect, it, vi } from 'vitest'
import { mountSuspended, registerEndpoint } from '@nuxt/test-utils/runtime'
import NaradiePage from '~/pages/admin/naradie/index.vue'
import { sk } from '~/i18n/sk'

// Náradie (D-88, D-87; #353): the AssetTypes with how their units stand.
const money = (amount: number) => ({ amount, currency: 'EUR' })
const assetType = (id: number, name: string, published = true) => ({
  id,
  name,
  description: '',
  dayRate: money(500),
  depositAmount: money(5000),
  hourlyRate: null,
  powerSourceId: null,
  useAreaIds: [],
  specifications: [],
  includedContents: '',
  handlingNotice: '',
  imageUrl: null,
  principalIds: [],
  compatibleIds: [],
  published,
})

registerEndpoint('/api/catalog/asset-types', () => [
  assetType(1, 'Vibračná doska'),
  assetType(2, 'SILVERCREST odvlhčovač'),
  assetType(3, 'Zametací stroj'),
  assetType(4, 'Starý kompresor', false),
])
// 2 and 4 have no unit at all; 3 only waits for its labels.
registerEndpoint('/api/admin/asset-type-units', () => [
  { assetTypeId: 1, rentable: 2, out: 1, toLabel: 0, offline: 0, poolEmpty: false },
  { assetTypeId: 3, rentable: 0, out: 0, toLabel: 2, offline: 0, poolEmpty: true },
])
registerEndpoint('/api/catalog/classification/power-sources', () => [])
registerEndpoint('/api/catalog/classification/use-areas', () => [])

const rowNames = (page: Awaited<ReturnType<typeof mountSuspended>>) =>
  page.findAll('.admin-catalog__row-name').map((row) => row.text())

describe('Náradie list (D-88, D-87)', () => {
  it('says how many tools nobody can rent, and filters to them', async () => {
    const page = await mountSuspended(NaradiePage)

    expect(page.find('.admin-catalog__banner').text()).toContain(
      sk.adminNaradie.poolEmptyBanner.replace('{count}', '2'),
    )
    await page.find('.admin-catalog__banner button').trigger('click')

    // The hidden one is not on the web, so it is not "unavailable" there.
    expect(rowNames(page)).toEqual(['SILVERCREST odvlhčovač', 'Zametací stroj'])
  })

  it('words the units of each tool, and opens it on its own page', async () => {
    const page = await mountSuspended(NaradiePage)
    const rows = page.findAll('.admin-catalog__row')
    const drill = rows.find((row) => row.text().includes('Vibračná doska'))!

    expect(drill.text()).toContain('● 2 na prenájom')
    expect(drill.text()).toContain('◐ 1 vonku')
    expect(drill.find('.derived-badge').exists()).toBe(false)
    expect(drill.find('a').attributes('href')).toBe('/admin/naradie/1')

    const sweeper = rows.find((row) => row.text().includes('Zametací stroj'))!
    expect(sweeper.text()).toContain('2 čaká na štítok')
    expect(sweeper.find('.derived-badge').text()).toBe(sk.adminNaradie.units.poolEmpty)
  })

  it('counts every filter', async () => {
    const page = await mountSuspended(NaradiePage)
    const counts = page
      .findAll('.admin-catalog__show-option')
      .map((option) => option.text().replace(/\s+/g, ' '))

    expect(counts).toEqual([
      'Všetko 4',
      'Na prenájom 1',
      'Bez kusov 2',
      'Čaká na štítok 1',
      'Skryté 1',
    ])
  })
})

// D-88 (#354): adding a tool ends with its unit count; W9 then applies.
describe('+ Pridať náradie (D-88, #354)', () => {
  it('registers the chosen count for the new tool right after creating it', async () => {
    const created: unknown[] = []
    const registered: unknown[] = []
    registerEndpoint('/api/catalog/asset-types', {
      method: 'POST',
      handler: async (event) => {
        const { readBody } = await import('h3')
        created.push(await readBody(event))
        return { id: 9 }
      },
    })
    registerEndpoint('/api/asset-registry/bulk-register', {
      method: 'POST',
      handler: async (event) => {
        const { readBody } = await import('h3')
        registered.push(await readBody(event))
        return { units: [] }
      },
    })
    const page = await mountSuspended(NaradiePage)

    await page.find('.admin-catalog__head button').trigger('click')
    const form = page.find('#asset-type-create-form')
    const [name, , dayRate, deposit] = form.findAll('input')
    await name!.setValue('Kotúčová píla')
    await dayRate!.setValue('12')
    await deposit!.setValue('100')
    expect(form.text()).toContain(sk.adminNaradie.newUnitsLabel)
    await form.find('#naradie-new-unit-count').setValue('2')
    await form.trigger('submit')

    await vi.waitFor(() => expect(registered).toEqual([{ csv: '9,2' }]))
    expect(created[0]).toMatchObject({ name: 'Kotúčová píla' })
  })
})
