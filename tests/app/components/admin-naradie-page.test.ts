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
  page.findAll('.admin-catalog__tname').map((row) => row.text())

const buttonByText = (page: Awaited<ReturnType<typeof mountSuspended>>, text: string) =>
  page.findAll('button').find((button) => button.text() === text)!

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

  it('shows the units of each tool as worded pills, the whole row opening it (D-91)', async () => {
    const page = await mountSuspended(NaradiePage)
    const rows = page.findAll('.admin-catalog__trow')
    const drill = rows.find((row) => row.text().includes('Vibračná doska'))!
    const pills = (row: typeof drill) =>
      row.findAll('.admin-catalog__pill').map((pill) => [pill.text(), pill.classes().at(-1)])

    // The name's link is stretched over the whole row (D-93).
    expect(drill.find('a.admin-catalog__tname').attributes('href')).toBe('/admin/naradie/1')
    expect(pills(drill)).toEqual([
      ['● 2 na prenájom', 'admin-catalog__pill--ok'],
      ['◐ 1 vonku', 'admin-catalog__pill--info'],
    ])

    const sweeper = rows.find((row) => row.text().includes('Zametací stroj'))!
    expect(pills(sweeper)).toEqual([
      ['2 čaká na štítok', 'admin-catalog__pill--neutral'],
      [sk.adminNaradie.units.poolEmpty, 'admin-catalog__pill--warn'],
    ])

    // A hidden tool says so, not "unavailable on the web".
    const hidden = rows.find((row) => row.text().includes('Starý kompresor'))!
    expect(pills(hidden)).toEqual([[sk.adminNaradie.units.hidden, 'admin-catalog__pill--neutral']])
  })

  it('counts every filter', async () => {
    const page = await mountSuspended(NaradiePage)
    const counts = page
      .findAll('.admin-catalog__show-option')
      .map((option) => option.text().replace(/\s+/g, ' '))

    expect(counts).toEqual([
      'Všetko (4)',
      'Na prenájom (1)',
      'Bez kusov (2)',
      'Čaká na štítok (1)',
      'Skryté (1)',
    ])
  })

  it('opens the price table and the catalog filters from the header', async () => {
    const page = await mountSuspended(NaradiePage)
    const hrefs = page.findAll('.admin-catalog__head-actions a').map((a) => a.attributes('href'))

    expect(hrefs).toEqual(['/admin/naradie?tab=prices', '/admin/naradie?tab=filters'])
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

    await buttonByText(page, sk.adminNaradie.newAction).trigger('click')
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

// D-91: several tools' units at once, restored from S-20.
describe('Hromadne pridať kusy (D-91)', () => {
  it('registers lines for several tools in one request and shows what waits for a label', async () => {
    const registered: unknown[] = []
    registerEndpoint('/api/asset-registry/bulk-register', {
      method: 'POST',
      handler: async (event) => {
        const { readBody } = await import('h3')
        registered.push(await readBody(event))
        return { units: [{}, {}, {}] }
      },
    })
    const page = await mountSuspended(NaradiePage)

    await buttonByText(page, sk.adminNaradie.bulkAction).trigger('click')
    const panel = page.find('.bulk-units')
    for (const [name, pickIndex] of [
      ['Vibr', 0],
      ['SILVER', 0],
    ] as const) {
      await panel.find('input[type="search"]').setValue(name)
      await panel.findAll('.bulk-units__match')[pickIndex]!.trigger('click')
      await buttonByText(page, sk.adminAssetRegistry.addLineAction).trigger('click')
    }
    // The second line gets 2 units.
    await panel.findAll('.bulk-units__line input')[1]!.setValue('2')
    await panel
      .findAll('button')
      .find((button) => button.text().startsWith('Zaregistrovať'))!
      .trigger('click')

    await vi.waitFor(() => expect(registered).toEqual([{ csv: ['1,1', '2,2'].join(String.fromCharCode(10)) }]))
    await vi.waitFor(() => expect(page.find('.admin-catalog__notice').exists()).toBe(true))
    expect(page.find('[aria-pressed="true"]').text()).toContain('Čaká na štítok')
  })
})

// D-93: units for a tool with none, right from its row.
describe('Pridať kusy in the row (D-93)', () => {
  it('is offered only where a tool has no unit, and registers the chosen count', async () => {
    const registered: unknown[] = []
    registerEndpoint('/api/asset-registry/bulk-register', {
      method: 'POST',
      handler: async (event) => {
        const { readBody } = await import('h3')
        registered.push(await readBody(event))
        return { units: [] }
      },
    })
    const page = await mountSuspended(NaradiePage)
    const rows = page.findAll('.admin-catalog__trow')
    const withAction = rows
      .filter((row) => row.find('.admin-catalog__quick').exists())
      .map((row) => row.find('.admin-catalog__tname').text())
    // 1 has units, 3 has units waiting for labels: neither is offered.
    expect(withAction).toEqual(['SILVERCREST odvlhčovač', 'Starý kompresor'])

    await rows[1]!.find('.admin-catalog__quick').trigger('click')
    const form = page.find('.admin-catalog__quick-form')
    await form.find('input').setValue('3')
    await form.trigger('submit')

    await vi.waitFor(() => expect(registered).toEqual([{ csv: '2,3' }]))
  })
})
