import { beforeEach, describe, expect, it } from 'vitest'
import type { TenantId } from '../../../../server/contexts/_shared'
import {
  NoShowAlreadyResolvedError,
  NoShowCancelNotAllowedError,
  ReservationNotActiveError,
} from '../../../../server/contexts/availability-reservation/types'
import {
  checkoutReservationGroup,
  confirmReservationGroup,
  resolveNoShow,
} from '../../../../server/contexts/availability-reservation/reservation'
import {
  createFakeAvailabilityReservationRepository,
  type FakeAvailabilityReservationRepository,
} from './fake-repository'

// D-92: the Operator resolves a NoShow — 'later' keeps the Reservation and
// its capacity; 'cancelled' cancels and releases it (D-08, D-33), only where
// nothing was paid. Either way the resolution is recorded once, per Tenant.
const tenantA = '11111111-1111-1111-1111-111111111111' as TenantId
const tenantB = '22222222-2222-2222-2222-222222222222' as TenantId
const SAW = 1
const OPERATOR = '33333333-3333-3333-3333-333333333333'

describe('resolveNoShow (D-92)', () => {
  let repo: FakeAvailabilityReservationRepository
  let reservationId: number

  beforeEach(async () => {
    repo = createFakeAvailabilityReservationRepository()
    repo.seedCapacity(SAW, 1)
    const { group, reservations } = await checkoutReservationGroup(repo, {
      tenantId: tenantA,
      lines: [{ assetTypeId: SAW, period: { startDay: '2026-03-05', endDay: '2026-03-06' } }],
    })
    await confirmReservationGroup(repo, { tenantId: tenantA, reservationGroupId: group.id })
    reservationId = reservations[0]!.id
  })

  const resolve = (over: Partial<Parameters<typeof resolveNoShow>[1]> = {}) =>
    resolveNoShow(repo, {
      tenantId: tenantA,
      reservationId,
      outcome: 'later',
      note: '  Zavolal, príde zajtra.  ',
      operatorId: OPERATOR,
      paidOrOnline: false,
      ...over,
    })

  it("'later' records the note and keeps the Reservation holding its days", async () => {
    const resolution = await resolve()

    expect(resolution).toMatchObject({ outcome: 'later', note: 'Zavolal, príde zajtra.', operatorId: OPERATOR })
    expect(repo.allReservations()[0]!.state).toBe('confirmed')
    expect(repo.getHeldCount(tenantA, SAW, '2026-03-05')).toBe(1)
    expect(await repo.listResolvedNoShowReservationIds(tenantA)).toEqual(new Set([reservationId]))
  })

  it("'cancelled' cancels and releases the days, in one go (D-08)", async () => {
    await resolve({ outcome: 'cancelled' })

    expect(repo.allReservations()[0]!.state).toBe('cancelled')
    expect(repo.getHeldCount(tenantA, SAW, '2026-03-05')).toBe(0)
    expect(repo.getHeldCount(tenantA, SAW, '2026-03-06')).toBe(0)
  })

  it('refuses to cancel what was paid or paid online, and records nothing (OQ #1)', async () => {
    await expect(resolve({ outcome: 'cancelled', paidOrOnline: true })).rejects.toThrow(
      NoShowCancelNotAllowedError,
    )
    expect(repo.allReservations()[0]!.state).toBe('confirmed')
    expect(await repo.listResolvedNoShowReservationIds(tenantA)).toEqual(new Set())
  })

  it('still lets a paid NoShow be noted as coming later', async () => {
    await expect(resolve({ paidOrOnline: true })).resolves.toMatchObject({ outcome: 'later' })
  })

  it('resolves a NoShow once', async () => {
    await resolve()
    await expect(resolve({ outcome: 'cancelled' })).rejects.toThrow(NoShowAlreadyResolvedError)
    expect(repo.allReservations()[0]!.state).toBe('confirmed')
  })

  it('refuses a Reservation that is no longer Confirmed', async () => {
    await resolve({ outcome: 'cancelled' })
    await expect(resolve()).rejects.toThrow(ReservationNotActiveError)
  })

  it("keeps each Tenant's resolutions apart (FR-33)", async () => {
    await resolve()
    expect(await repo.listResolvedNoShowReservationIds(tenantB)).toEqual(new Set())
    await expect(resolve({ tenantId: tenantB })).rejects.toThrow()
  })
})
