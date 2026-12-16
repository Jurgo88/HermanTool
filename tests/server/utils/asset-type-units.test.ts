import { describe, expect, it } from 'vitest'
import { summariseAssetTypeUnits } from '../../../server/utils/asset-type-units'

// D-88 / D-87 / D-38 (#353): the Náradie list's unit summary.
describe('summariseAssetTypeUnits', () => {
  const DRILL = 1
  const SAW = 2
  const MIXER = 3

  it('counts the pool (rentable + out) and the units outside it', () => {
    const [drill] = summariseAssetTypeUnits(
      [
        { assetId: 10, assetTypeId: DRILL, status: 'rentable' },
        { assetId: 11, assetTypeId: DRILL, status: 'in_possession' },
        { assetId: 12, assetTypeId: DRILL, status: 'under_inspection' },
        { assetId: 13, assetTypeId: DRILL, status: 'unavailable' },
        { assetId: 14, assetTypeId: DRILL, status: 'unavailable' },
      ],
      new Set([13]),
    )
    expect(drill).toEqual({
      assetTypeId: DRILL,
      rentable: 1,
      out: 2,
      toLabel: 1,
      offline: 1,
      poolEmpty: false,
    })
  })

  it('is pool-empty while every unit still waits for its label (D-87)', () => {
    const [saw] = summariseAssetTypeUnits(
      [
        { assetId: 20, assetTypeId: SAW, status: 'unavailable' },
        { assetId: 21, assetTypeId: SAW, status: 'unavailable' },
      ],
      new Set([20, 21]),
    )
    expect(saw).toMatchObject({ toLabel: 2, poolEmpty: true })
  })

  it('keeps an AssetType that is only out with a Customer in the pool (D-38)', () => {
    const [mixer] = summariseAssetTypeUnits(
      [{ assetId: 30, assetTypeId: MIXER, status: 'in_possession' }],
      new Set(),
    )
    expect(mixer?.poolEmpty).toBe(false)
  })

  it('leaves out retired units and AssetTypes without any unit', () => {
    expect(
      summariseAssetTypeUnits([{ assetId: 40, assetTypeId: DRILL, status: 'retired' }], new Set()),
    ).toEqual([])
  })
})
