import { describe, expect, it } from 'vitest'
import { filterFromQuery, filterToQuery } from '../../../app/utils/reservation-list-filter'

describe('reservation list filter (S-30)', () => {
  it('defaults when the URL is empty', () => {
    expect(filterFromQuery({})).toEqual({
      window: 'upcoming',
      from: '',
      to: '',
      states: ['pending', 'confirmed'],
      q: '',
    })
    expect(filterToQuery(filterFromQuery({}))).toEqual({})
  })

  it('round-trips a custom view', () => {
    const query = {
      window: 'custom',
      from: '2026-12-01',
      to: '2026-12-31',
      states: 'cancelled,expired',
      q: 'Novák',
    }
    expect(filterToQuery(filterFromQuery(query))).toEqual(query)
  })

  it('falls back on a hand-edited URL', () => {
    expect(
      filterFromQuery({ window: 'custom', from: '2026-12-01', states: 'fulfilled', q: ['a', 'b'] }),
    ).toMatchObject({ window: 'upcoming', states: ['pending', 'confirmed'], q: 'a' })
  })

  it('keeps states in canonical order', () => {
    expect(filterFromQuery({ states: 'expired,pending' }).states).toEqual(['pending', 'expired'])
  })
})
