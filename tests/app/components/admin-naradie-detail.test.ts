import { describe, expect, it, vi } from 'vitest'
import { mountSuspended, registerEndpoint } from '@nuxt/test-utils/runtime'
import DetailPage from '~/pages/admin/naradie/[id].vue'
import { sk } from '~/i18n/sk'

// D-93: one tool in two parts; every card saves on its own and sends only
// its own fields, so one card never overwrites another's unsaved edits.
const money = (amount: number) => ({ amount, currency: 'EUR' })
const tool = {
  id: 1,
  name: 'Vibračná doska',
  description: 'Na zhutňovanie.',
  dayRate: money(2500),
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
  published: true,
}
const patches: unknown[] = []
const hourly: unknown[] = []

registerEndpoint('/api/catalog/asset-types', () => [tool])
registerEndpoint('/api/catalog/classification/power-sources', () => [])
registerEndpoint('/api/catalog/classification/use-areas', () => [])
registerEndpoint('/api/admin/asset-type-units', () => [])
registerEndpoint('/api/asset-registry/assets/tagged', () => [])
registerEndpoint('/api/asset-registry/assets/pending-activation', () => [])
registerEndpoint('/api/catalog/asset-types/1/images', () => [])
registerEndpoint('/api/catalog/asset-types/1', {
  method: 'PATCH',
  handler: async (event) => {
    const { readBody } = await import('h3')
    patches.push(await readBody(event))
    return {}
  },
})
registerEndpoint('/api/catalog/asset-types/1/hourly-rate', {
  method: 'PUT',
  handler: async (event) => {
    const { readBody } = await import('h3')
    hourly.push(await readBody(event))
    return {}
  },
})

describe('Náradie detail (D-93)', () => {
  it('shows Základné with the name, prices and units, and Stránka na webe', async () => {
    const page = await mountSuspended(DetailPage, { route: '/admin/naradie/1' })

    expect(page.findAll('[role="tab"]').map((tab) => tab.text())).toEqual([
      sk.adminNaradie.tabs.basics,
      sk.adminNaradie.tabs.web,
    ])
    expect(page.text()).toContain(sk.adminNaradie.cards.essentials)
    expect(page.text()).toContain(sk.adminAssetTypeUnits.heading.replace('{count}', '0'))
  })

  it('saves the essentials card with only its own fields, and the hourly rate apart', async () => {
    patches.length = 0
    hourly.length = 0
    const page = await mountSuspended(DetailPage, { route: '/admin/naradie/1' })
    const form = page.find('#naradie-form-essentials')

    await form.find('input[name="asset-type-name"]').setValue('Vibračná doska 90 kg')
    await page.find('.naradie-detail__field input').setValue('6,50')
    await form.trigger('submit')

    await vi.waitFor(() => expect(patches).toHaveLength(1))
    expect(Object.keys(patches[0] as object).sort()).toEqual(['dayRate', 'depositAmount', 'name'])
    expect(patches[0]).toMatchObject({ name: 'Vibračná doska 90 kg' })
    await vi.waitFor(() =>
      expect(hourly).toEqual([{ hourlyRate: { amount: 650, currency: 'EUR' } }]),
    )
  })
})
