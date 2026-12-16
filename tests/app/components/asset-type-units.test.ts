import { describe, expect, it, vi } from 'vitest'
import { mountSuspended, registerEndpoint } from '@nuxt/test-utils/runtime'
import AssetTypeUnits from '~/components/AssetTypeUnits.vue'
import { sk } from '~/i18n/sk'

// C-33 (D-88, W9; #353): the units of one tool, inside its Náradie page.
const DRILL = 7
let tagged: { assetId: number; assetTypeId: number; tagCode: string; status: string }[] = []
let pending: { assetId: number; assetTypeId: number; tagCode: string; neverActivated: boolean }[] =
  []
const registered: unknown[] = []

registerEndpoint('/api/asset-registry/assets/tagged', () => tagged)
registerEndpoint('/api/asset-registry/assets/pending-activation', () => pending)
registerEndpoint('/api/asset-registry/bulk-register', {
  method: 'POST',
  handler: async (event) => {
    const { readBody } = await import('h3')
    registered.push(await readBody(event))
    tagged = [{ assetId: 50, assetTypeId: DRILL, tagCode: 'RS-0050', status: 'unavailable' }]
    pending = [{ assetId: 50, assetTypeId: DRILL, tagCode: 'RS-0050', neverActivated: true }]
    return { units: [{ assetId: 50, assetTypeId: DRILL, tagCode: 'RS-0050' }] }
  },
})

const mount = () =>
  mountSuspended(AssetTypeUnits, { props: { assetTypeId: DRILL, assetTypeName: 'Vŕtačka' } })

describe('AssetTypeUnits (C-33, D-88)', () => {
  it('says what an empty tool means on the web', async () => {
    tagged = []
    pending = []
    const units = await mount()

    expect(units.text()).toContain(sk.adminAssetTypeUnits.empty)
  })

  it('registers the chosen count for this tool only, waiting for its label (W9)', async () => {
    tagged = [{ assetId: 9, assetTypeId: 99, tagCode: 'RS-0009', status: 'rentable' }]
    pending = []
    const units = await mount()

    // Another tool's unit is not listed here.
    expect(units.text()).not.toContain('RS-0009')

    const add = units.find('form.asset-type-units__add')
    expect(add.text()).toContain(sk.adminAssetTypeUnits.addAction.replace('{count}', '1'))
    await add.trigger('submit')

    await vi.waitFor(() => expect(units.text()).toContain('RS-0050'))
    expect(registered.at(-1)).toEqual({ csv: `${DRILL},1` })
    expect(units.text()).toContain(sk.adminAssetRegistry.toLabelStatus)
    expect(units.text()).toContain(sk.adminAssetTypeUnits.stuckAction.replace('{count}', '1'))
  })
})
