import { describe, expect, it } from 'vitest'
import { nextPickedPeriod } from '../../../app/utils/period-pick'

const none = { startDay: null, endDay: null }

describe('nextPickedPeriod (S-02, D-58, #281)', () => {
  it('picks a one-day period with the first click', () => {
    expect(nextPickedPeriod(none, '2026-12-10')).toEqual({
      startDay: '2026-12-10',
      endDay: '2026-12-10',
    })
  })

  it('stretches a one-day period to a later day', () => {
    const one = { startDay: '2026-12-10', endDay: '2026-12-10' }
    expect(nextPickedPeriod(one, '2026-12-13')).toEqual({
      startDay: '2026-12-10',
      endDay: '2026-12-13',
    })
  })

  it('keeps a one-day period when the same day is clicked again', () => {
    const one = { startDay: '2026-12-10', endDay: '2026-12-10' }
    expect(nextPickedPeriod(one, '2026-12-10')).toEqual(one)
  })

  it('starts again from an earlier day', () => {
    const one = { startDay: '2026-12-10', endDay: '2026-12-10' }
    expect(nextPickedPeriod(one, '2026-12-08')).toEqual({
      startDay: '2026-12-08',
      endDay: '2026-12-08',
    })
  })

  it('starts again with any click once a longer period is picked', () => {
    const range = { startDay: '2026-12-10', endDay: '2026-12-13' }
    expect(nextPickedPeriod(range, '2026-12-15')).toEqual({
      startDay: '2026-12-15',
      endDay: '2026-12-15',
    })
    expect(nextPickedPeriod(range, '2026-12-11')).toEqual({
      startDay: '2026-12-11',
      endDay: '2026-12-11',
    })
  })
})
