import { describe, expect, it } from 'vitest'
import type { Reservation } from '../../../server/contexts/availability-reservation'
import type { RentalAgreement } from '../../../server/contexts/handover-possession'
import {
  buildAdminToday,
  partOfDayAt,
  type AdminTodayInput,
} from '../../../server/utils/admin-today'
import type { ScheduledLeg } from '../../../server/utils/delivery-schedule'

const TODAY = '2026-03-10'
const TOMORROW = '2026-03-11'

const reservation = (id: number, groupId: number, startDay: string, endDay: string) =>
  ({ id, reservationGroupId: groupId, period: { startDay, endDay } }) as Reservation

const person = {
  assetTypeName: 'Vŕtacie kladivo',
  customerName: 'Jana',
  customerPhone: '+421900000000',
}

const leg = (overrides: Partial<ScheduledLeg>): ScheduledLeg =>
  ({
    deliveryId: 1,
    reservationGroupId: 1,
    leg: 'delivery',
    day: TODAY,
    timeWindow: 'morning',
    confirmed: true,
    requestedTime: '09:00',
    outsideZone: false,
    municipality: 'Jacovce',
    address: 'Hlavná 1',
    fee: { amount: 1200, currency: 'EUR' },
    distanceKm: 8,
    feeAttested: false,
    feePayment: null,
    phoneConfirmation: null,
    effectiveTime: '09:00',
    customerName: 'Jana',
    customerPhone: '+421900000000',
    ...overrides,
  }) as ScheduledLeg

const empty = (): AdminTodayInput => ({
  today: TODAY,
  tomorrow: TOMORROW,
  hour: 9,
  assetTypes: [],
  unitSummaries: [],
  alerts: { failingJobs: [], backupNeverRan: false, erasureStale: false },
  overdue: [],
  pickups: [],
  returns: [],
  noShows: [],
  legs: [],
  tomorrowPickups: [],
})

describe('buildAdminToday (S-31, D-79)', () => {
  it('marks a pickup whose group has a Delivery that day, and a return whose group has a Collection', () => {
    const view = buildAdminToday({
      ...empty(),
      pickups: [
        {
          reservation: reservation(1, 10, TODAY, '2026-03-12'),
          ...person,
          handlingNotice: '',
          customerId: 1,
        },
        {
          reservation: reservation(2, 20, TODAY, '2026-03-12'),
          ...person,
          handlingNotice: '',
          customerId: 2,
        },
      ],
      returns: [
        {
          reservation: reservation(3, 30, '2026-03-08', TODAY),
          rentalAgreement: { id: 7, assetId: 70 } as RentalAgreement,
          ...person,
          customerId: 3,
        },
      ],
      legs: [
        leg({ deliveryId: 1, reservationGroupId: 10, leg: 'delivery' }),
        leg({ deliveryId: 2, reservationGroupId: 30, leg: 'collection' }),
      ],
    })

    expect(view.pickups.map((p) => [p.reservationId, p.viaDelivery])).toEqual([
      [1, true],
      [2, false],
    ])
    expect(view.returns[0]!.viaDelivery).toBe(true)
  })

  it('lists a NoShow once — not again when it is still one of today’s pickups', () => {
    const today = reservation(1, 10, TODAY, '2026-03-12')
    const earlier = reservation(2, 20, '2026-03-08', '2026-03-12')
    const view = buildAdminToday({
      ...empty(),
      pickups: [{ reservation: today, ...person, handlingNotice: '', customerId: 1 }],
      noShows: [
        { reservation: today, ...person },
        { reservation: earlier, ...person },
      ],
    })

    expect(view.noShows.map((n) => n.reservationId)).toEqual([2])
  })

  it('splits legs into today and tomorrow and leaves out groups waiting on the Customer', () => {
    const view = buildAdminToday({
      ...empty(),
      legs: [
        leg({ deliveryId: 1, day: TODAY }),
        leg({ deliveryId: 2, day: TOMORROW }),
        leg({ deliveryId: 3, day: TODAY, confirmed: false }),
      ],
    })

    expect(view.deliveries.map((l) => l.deliveryId)).toEqual([1])
    expect(view.tomorrowDeliveries.map((l) => l.deliveryId)).toEqual([2])
  })

  it("applies #315's rules to each leg, so S-31 and the bar's count agree", () => {
    const view = buildAdminToday({
      ...empty(),
      legs: [
        leg({ deliveryId: 1, outsideZone: true, fee: null }),
        leg({ deliveryId: 2, outsideZone: true }),
        leg({ deliveryId: 3, outsideZone: true, day: TOMORROW }),
      ],
    })

    expect(view.deliveries.map((l) => [l.deliveryId, l.needsPrice, l.feeToAttest])).toEqual([
      [1, true, false],
      [2, false, true],
    ])
    expect(view.tomorrowDeliveries[0]!.feeToAttest).toBe(false)
  })

  it('shows the agreed time and flags a leg still to call (D-80)', () => {
    const view = buildAdminToday({
      ...empty(),
      legs: [
        leg({ deliveryId: 1 }),
        leg({
          deliveryId: 2,
          phoneConfirmation: { agreedTime: '11:00', confirmedAt: new Date() },
          effectiveTime: '11:00',
        }),
      ],
    })

    expect(
      view.deliveries.map((l) => [l.deliveryId, l.needsCall, l.phoneConfirmed, l.effectiveTime]),
    ).toEqual([
      [1, true, false, '09:00'],
      [2, false, true, '11:00'],
    ])
  })

  it('carries the Asset of an Overdue Possession, for the link to S-13', () => {
    const view = buildAdminToday({
      ...empty(),
      overdue: [
        {
          reservation: reservation(5, 50, '2026-03-05', '2026-03-07'),
          rentalAgreement: { id: 9, assetId: 90 } as RentalAgreement,
          daysOverdue: 3,
          lateMinutes: null,
          shortfallDay: '2026-03-12',
          ...person,
        },
      ],
    })

    expect(view.overdue[0]).toMatchObject({
      reservationId: 5,
      assetId: 90,
      daysOverdue: 3,
      shortfallDay: '2026-03-12',
    })
  })
})

describe('S-32 Prehľad (D-89, D-88, D-87; #355)', () => {
  const summary = (assetTypeId: number, over: Partial<Record<string, number | boolean>> = {}) => ({
    assetTypeId,
    rentable: 0,
    out: 0,
    toLabel: 0,
    offline: 0,
    poolEmpty: true,
    ...over,
  })

  it('counts published tools nobody can rent, and units waiting for a label', () => {
    const view = buildAdminToday({
      ...empty(),
      assetTypes: [
        { id: 1, name: 'Vibračná doska', published: true },
        { id: 2, name: 'Odvlhčovač', published: true },
        { id: 3, name: 'Zametací stroj', published: true },
        { id: 4, name: 'Skrytý kompresor', published: false },
      ],
      unitSummaries: [
        summary(1, { rentable: 2, poolEmpty: false }),
        summary(3, { toLabel: 2 }),
      ],
    })

    expect(view.catalog).toEqual({
      poolEmptyCount: 2,
      poolEmptySample: ['Odvlhčovač', 'Zametací stroj'],
      toLabelCount: 2,
    })
  })

  it('plans the day: untimed day rentals first, then by time across pickups, returns and legs', () => {
    const view = buildAdminToday({
      ...empty(),
      pickups: [
        {
          reservation: {
            ...reservation(1, 10, TODAY, TODAY),
            period: { startDay: TODAY, endDay: TODAY, startMinute: 600, endMinute: 720 },
          } as Reservation,
          ...person,
          handlingNotice: '',
          customerId: 1,
        },
        {
          reservation: reservation(2, 20, TODAY, '2026-03-12'),
          ...person,
          assetTypeName: 'Píla',
          handlingNotice: '',
          customerId: 2,
        },
      ],
      legs: [leg({ deliveryId: 5, reservationGroupId: 20, effectiveTime: '08:30' })],
    })

    expect(view.plan.map((row) => [row.kind, row.time, row.note])).toEqual([
      ['pickup', null, 'viaDelivery'],
      ['delivery', '08:30', 'needsCall'],
      ['pickup', '10:00', null],
    ])
    expect(view.plan[1]?.subject).toBe('Hlavná 1, Jacovce')
  })

  it('greets by the Tenant’s hour', () => {
    expect([partOfDayAt(7), partOfDayAt(12), partOfDayAt(19)]).toEqual([
      'morning',
      'day',
      'evening',
    ])
  })
})
