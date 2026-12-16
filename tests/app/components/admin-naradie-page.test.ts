import { describe, expect, it } from 'vitest'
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
