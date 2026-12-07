// S-30 Rezervácie: the pure parts of the list — query parsing against the
// Tenant's today, the derived physical side, and grouping by
// ReservationGroup (D-13). The SQL is covered by
// reservation-list-view.integration.test.ts.
import { describe, expect, it } from 'vitest'
import {
  derivePossession,
  groupReservationRows,
  InvalidReservationListQueryError,
  parseReservationListQuery,
  type ReservationListRow,
} from '../../../server/utils/reservation-list-view'

const today = '2026-12-07'

function row(overrides: Partial<ReservationListRow> = {}): ReservationListRow {
  return {
    reservationId: 1,
    reservationGroupId: 10,
    assetTypeName: 'Vŕtacie kladivo',
    startDay: '2026-12-08',
    endDay: '2026-12-09',
    startMinute: null,
    endMinute: null,
    state: 'confirmed',
    pendingExpiresAt: new Date('2026-12-07T10:00:00Z'),
    paymentMethod: 'online',
    hasDelivery: false,
    customerId: 5,
    customerName: 'Ján Novák',
    customerPhone: '+421900111222',
    rentalAgreementId: null,
    handoverOutAt: null,
    handoverInAt: null,
    declaredLostAt: null,
    ...overrides,
  }
}

describe('parseReservationListQuery', () => {
  it('defaults to the next 30 days, Pending and Confirmed', () => {
    expect(parseReservationListQuery({}, today)).toEqual({
      window: 'upcoming',
      fromDay: '2026-12-07',
      toDay: '2027-01-06',
      states: ['pending', 'confirmed'],
      search: null,
    })
  })

  it('resolves "current" to today only', () => {
    expect(parseReservationListQuery({ window: 'current' }, today)).toMatchObject({
      fromDay: today,
      toDay: today,
    })
  })

  it('takes a custom range of up to 92 days', () => {
    expect(
      parseReservationListQuery({ window: 'custom', from: '2026-12-01', to: '2027-03-03' }, today),
    ).toMatchObject({ fromDay: '2026-12-01', toDay: '2027-03-03' })
  })

  it.each([
    [{ window: 'custom', from: '2026-12-01' }],
    [{ window: 'custom', from: '2026-12-10', to: '2026-12-01' }],
    [{ window: 'custom', from: '2026-12-01', to: '2027-03-04' }],
    [{ window: 'custom', from: '1.12.2026', to: '2026-12-02' }],
    [{ window: 'everything' }],
    [{ states: 'pending,fulfilled' }],
  ])('rejects %j', (query) => {
    expect(() => parseReservationListQuery(query, today)).toThrow(InvalidReservationListQueryError)
  })

  it('parses states and trims the search', () => {
    expect(
      parseReservationListQuery({ states: 'cancelled, expired,cancelled', q: '  Novák ' }, today),
    ).toMatchObject({ states: ['cancelled', 'expired'], search: 'Novák' })
  })
})

describe('derivePossession', () => {
  it.each([
    [{}, 'not_handed_out'],
    [{ rentalAgreementId: 3 }, 'with_customer'],
    [{ rentalAgreementId: 3, handoverInAt: new Date() }, 'returned'],
    [{ rentalAgreementId: 3, declaredLostAt: new Date() }, 'lost'],
  ] as const)('%j → %s', (overrides, expected) => {
    expect(derivePossession(row(overrides))).toBe(expected)
  })
})

describe('groupReservationRows', () => {
  it('groups by ReservationGroup, ordered by the earliest start', () => {
    const groups = groupReservationRows(
      [
        row({ reservationId: 1, reservationGroupId: 10, startDay: '2026-12-10' }),
        row({ reservationId: 2, reservationGroupId: 20, startDay: '2026-12-08' }),
        row({
          reservationId: 3,
          reservationGroupId: 10,
          startDay: '2026-12-09',
          assetTypeName: 'Lešenie',
        }),
      ],
      today,
    )
    expect(groups.map((g) => g.reservationGroupId)).toEqual([20, 10])
    expect(groups[1]!.reservations.map((r) => r.reservationId)).toEqual([3, 1])
  })

  it('puts a day Reservation before an hourly one on the same day', () => {
    const [group] = groupReservationRows(
      [
        row({
          reservationId: 1,
          startMinute: 540,
          endMinute: 660,
          startDay: '2026-12-08',
          endDay: '2026-12-08',
        }),
        row({ reservationId: 2 }),
      ],
      today,
    )
    expect(group!.reservations.map((r) => r.reservationId)).toEqual([2, 1])
    expect(group!.reservations[1]!.period).toEqual({
      startDay: '2026-12-08',
      endDay: '2026-12-08',
      startMinute: 540,
      endMinute: 660,
    })
    expect(group!.reservations[0]!.period).toEqual({ startDay: '2026-12-08', endDay: '2026-12-09' })
  })

  it('marks a Confirmed Reservation starting today and not handed out as a pickup', () => {
    const [group] = groupReservationRows(
      [
        row({ reservationId: 1, startDay: today }),
        row({ reservationId: 2, startDay: today, rentalAgreementId: 4 }),
        row({ reservationId: 3, startDay: today, state: 'pending' }),
      ],
      today,
    )
    expect(group!.reservations.map((r) => [r.reservationId, r.pickupToday])).toEqual([
      [1, true],
      [2, false],
      [3, false],
    ])
  })

  it('shows the hold deadline only for Pending, and no Customer when there is none', () => {
    const [group] = groupReservationRows(
      [row({ state: 'pending', customerId: null, customerName: null, customerPhone: null })],
      today,
    )
    expect(group!.customer).toBeNull()
    expect(group!.reservations[0]!.pendingExpiresAt).toEqual(new Date('2026-12-07T10:00:00Z'))
    const [confirmed] = groupReservationRows([row()], today)
    expect(confirmed!.reservations[0]!.pendingExpiresAt).toBeNull()
  })
})
