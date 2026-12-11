import { describe, expect, it } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { readBody } from 'h3'
import { mountSuspended, registerEndpoint } from '@nuxt/test-utils/runtime'
import AssetPage from '~/pages/admin/counter/assets/[assetId].vue'

// S-13, D-81 (#243): returning an Asset to the pool is PIN-confirmed (FR-36).
const settledAgreement = {
  id: 11,
  operatorId: 'op-1',
  handoverOutAt: '2026-03-05T08:00:00Z',
  handoverOutRecordedAt: '2026-03-05T08:00:00Z',
  handoverOutBackdateReason: null,
  handoverInAt: '2026-03-08T15:00:00Z',
  handoverInRecordedAt: '2026-03-08T15:00:00Z',
  handoverInBackdateReason: null,
  settlementCompletedAt: '2026-03-08T15:10:00Z',
  returnedToPoolAt: null,
  declaredLostAt: null,
  declaredLostReason: null,
  declaredLostOperatorId: null,
}

describe('S-13 return to the pool (D-81, FR-36)', () => {
  it('asks for the PIN first and sends it with the request', async () => {
    registerEndpoint('/api/handover/assets/5/attestation-history', () => ({
      asset: { id: 5, assetTypeId: 1, status: 'under_inspection' },
      assetTypeName: 'Vŕtacie kladivo',
      tagCode: 'HT-0005',
      history: [
        {
          rentalAgreement: settledAgreement,
          conditionReports: [],
          depositTaken: null,
          depositReturned: null,
        },
      ],
      operatorNames: { 'op-1': 'Juraj' },
    }))
    const posted: unknown[] = []
    registerEndpoint('/api/handover/rental-agreements/11/return-to-pool', {
      method: 'POST',
      handler: async (event) => {
        posted.push(await readBody(event))
        return {}
      },
    })
    const page = await mountSuspended(AssetPage, { route: '/admin/counter/assets/5' })

    const action = page.findAll('button').find((b) => b.text() === 'Vrátiť do dostupných')!
    await action.trigger('click')
    await flushPromises()
    expect(posted).toEqual([])

    const pinInput = page.find('input[inputmode="numeric"]')
    await pinInput.setValue('1234')
    await pinInput.element.closest('form')!.dispatchEvent(new Event('submit'))
    await flushPromises()

    expect(posted).toEqual([{ pin: '1234' }])
  })
})
