import { describe, expect, it } from 'vitest'
import { CATALOG_IMAGE_SIZE, fitRect } from '../../../app/utils/catalog-image'

// D-78: the browser fits a photograph into an 800×800 square, centred.
describe('fitRect', () => {
  it('fits a landscape photo to the width and centres it vertically', () => {
    expect(fitRect(4000, 3000)).toEqual({ x: 0, y: 100, width: 800, height: 600 })
  })

  it('fits a portrait photo to the height and centres it horizontally', () => {
    expect(fitRect(1000, 2000)).toEqual({ x: 200, y: 0, width: 400, height: 800 })
  })

  it('scales a small photo up to fill the square, never past it', () => {
    const rect = fitRect(200, 200)
    expect(rect).toEqual({ x: 0, y: 0, width: CATALOG_IMAGE_SIZE, height: CATALOG_IMAGE_SIZE })
  })
})
