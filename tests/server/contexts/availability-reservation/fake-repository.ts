// In-memory stand-in for AvailabilityReservationRepository, used by
// reservation.test.ts so the domain logic in
// server/contexts/availability-reservation/reservation.ts is exercised
// without a database (Part 4 §14.2). Mirrors the real Postgres
// repository's tenant-scoping and D-33 atomic-hold semantics closely
// enough to prove checkout atomicity and reap-on-contention at the unit
// level; the OQ #23 genuine-concurrency proof still requires real
// Postgres (see the integration test).
import type { TenantId } from '../../../../server/contexts/_shared'
import type {
  AvailabilityReservationRepository,
  CapacitySource,
  DayActivity,
  NewReservation,
} from '../../../../server/contexts/availability-reservation/repository'
import type {
  NoShowResolution,
  Reservation,
  ReservationGroup,
  ReservationState,
} from '../../../../server/contexts/availability-reservation/types'
import { eachDayOfPeriod } from '../../../../server/contexts/availability-reservation/rental-period'
import { addDayActivity } from '../../../../server/contexts/availability-reservation/repository'

interface State {
  reservationGroups: ReservationGroup[]
  reservations: Reservation[]
  holds: Map<string, number>
  capacities: Map<number, number>
  accessoryPrincipals: Map<number, number[]>
  noShowResolutions: (NoShowResolution & { tenantId: TenantId })[]
  nextGroupId: number
  nextReservationId: number
}

// D-76: one counter per 30-minute slot.
function holdKey(tenantId: TenantId, assetTypeId: number, day: string, slot: number): string {
  return `${tenantId}:${assetTypeId}:${day}:${slot}`
}

function cloneState(state: State): State {
  return {
    reservationGroups: state.reservationGroups.map((g) => ({ ...g })),
    reservations: state.reservations.map((r) => ({ ...r, period: { ...r.period } })),
    holds: new Map(state.holds),
    capacities: new Map(state.capacities),
    accessoryPrincipals: new Map(state.accessoryPrincipals),
    noShowResolutions: state.noShowResolutions.map((r) => ({ ...r })),
    nextGroupId: state.nextGroupId,
    nextReservationId: state.nextReservationId,
  }
}

export interface FakeAvailabilityReservationRepository extends AvailabilityReservationRepository {
  // Stands in for Asset Registry's Rentable count (D-02: the real
  // repository reads this through Asset Registry's published interface;
  // this fake short-circuits straight to a seeded value).
  seedCapacity(assetTypeId: number, capacity: number): void
  // Stands in for Catalog's Accessory links (D-57).
  seedAccessory(accessoryAssetTypeId: number, principalIds: number[]): void
  // The busiest slot of the day — for a day Reservation every slot is equal.
  getHeldCount(tenantId: TenantId, assetTypeId: number, day: string): number
  getSlotHeldCount(tenantId: TenantId, assetTypeId: number, day: string, slot: number): number
  allReservations(): Reservation[]
}

export function createFakeAvailabilityReservationRepository(): FakeAvailabilityReservationRepository {
  const state: State = {
    reservationGroups: [],
    reservations: [],
    holds: new Map(),
    capacities: new Map(),
    accessoryPrincipals: new Map(),
    noShowResolutions: [],
    nextGroupId: 1,
    nextReservationId: 1,
  }

  function build(target: State): FakeAvailabilityReservationRepository {
    return {
      seedCapacity(assetTypeId, capacity) {
        target.capacities.set(assetTypeId, capacity)
      },

      seedAccessory(accessoryAssetTypeId, principalIds) {
        target.accessoryPrincipals.set(accessoryAssetTypeId, principalIds)
      },

      async getAccessoryPrincipals(_tenantId, assetTypeIds) {
        const principals = new Map<number, number[]>()
        for (const id of assetTypeIds) {
          const list = target.accessoryPrincipals.get(id)
          if (list) principals.set(id, [...list])
        }
        return principals
      },

      getHeldCount(tenantId, assetTypeId, day) {
        let max = 0
        for (let slot = 0; slot < 48; slot++) {
          max = Math.max(max, target.holds.get(holdKey(tenantId, assetTypeId, day, slot)) ?? 0)
        }
        return max
      },

      getSlotHeldCount(tenantId, assetTypeId, day, slot) {
        return target.holds.get(holdKey(tenantId, assetTypeId, day, slot)) ?? 0
      },

      allReservations() {
        return target.reservations.map((r) => ({ ...r }))
      },

      async insertReservationGroup(tenantId, paymentMethod = 'online') {
        const group: ReservationGroup = {
          id: target.nextGroupId++,
          tenantId,
          paymentMethod,
          createdAt: new Date(),
          termsVersion: null,
          termsAcceptedAt: null,
        }
        target.reservationGroups.push(group)
        return { ...group }
      },

      async getReservationGroup(tenantId, id) {
        const group = target.reservationGroups.find((g) => g.tenantId === tenantId && g.id === id)
        return group ? { ...group } : null
      },

      async recordTermsAcceptance(tenantId, reservationGroupId, termsVersion) {
        const group = target.reservationGroups.find((g) => g.tenantId === tenantId && g.id === reservationGroupId)
        if (!group) return null
        group.termsVersion = termsVersion
        group.termsAcceptedAt = new Date()
        return { ...group }
      },

      async listReservationsForGroup(tenantId, reservationGroupId) {
        return target.reservations
          .filter((r) => r.tenantId === tenantId && r.reservationGroupId === reservationGroupId)
          .map((r) => ({ ...r }))
      },

      async getReservation(tenantId, id) {
        const reservation = target.reservations.find((r) => r.tenantId === tenantId && r.id === id)
        return reservation ? { ...reservation } : null
      },

      async insertReservation(tenantId, params: NewReservation) {
        const now = new Date()
        const reservation: Reservation = {
          id: target.nextReservationId++,
          tenantId,
          reservationGroupId: params.reservationGroupId,
          assetTypeId: params.assetTypeId,
          period: { ...params.period },
          state: 'pending',
          pendingExpiresAt: params.pendingExpiresAt,
          createdAt: now,
          stateChangedAt: now,
          dayRate: params.dayRate ?? null,
          holdEndMinute: params.holdEndMinute ?? null,
          holdsReleasedFrom: null,
        }
        target.reservations.push(reservation)
        return { ...reservation }
      },

      async transitionReservationState(tenantId, id, { from, to }) {
        const reservation = target.reservations.find(
          (r) => r.tenantId === tenantId && r.id === id && r.state === from,
        )
        if (!reservation) return null
        reservation.state = to as ReservationState
        reservation.stateChangedAt = new Date()
        return { ...reservation }
      },

      async tryIncrementHolds(tenantId, assetTypeId, day, slots, capacity) {
        // All-or-nothing, as the real repository's take-back makes it.
        const keys = slots.map((slot) => holdKey(tenantId, assetTypeId, day, slot))
        if (keys.some((key) => (target.holds.get(key) ?? 0) >= capacity)) return false
        for (const key of keys) target.holds.set(key, (target.holds.get(key) ?? 0) + 1)
        return true
      },

      async recordHoldsRelease(tenantId, reservationId, release) {
        const reservation = target.reservations.find(
          (r) =>
            r.tenantId === tenantId && r.id === reservationId && r.state === 'confirmed' && r.holdsReleasedFrom === null,
        )
        if (!reservation) return null
        reservation.holdsReleasedFrom = { ...release }
        return { ...reservation }
      },

      async decrementHolds(tenantId, assetTypeId, day, slots) {
        for (const slot of slots) {
          const key = holdKey(tenantId, assetTypeId, day, slot)
          const current = target.holds.get(key) ?? 0
          if (current > 0) target.holds.set(key, current - 1)
        }
      },

      async findStalePendingReservationForDay(tenantId, assetTypeId, day) {
        const now = Date.now()
        const reservation = target.reservations.find(
          (r) =>
            r.tenantId === tenantId &&
            r.assetTypeId === assetTypeId &&
            r.state === 'pending' &&
            r.pendingExpiresAt.getTime() < now &&
            r.period.startDay <= day &&
            r.period.endDay >= day,
        )
        return reservation ? { ...reservation } : null
      },

      async findStalePendingReservations(tenantId) {
        const now = Date.now()
        return target.reservations
          .filter((r) => r.tenantId === tenantId && r.state === 'pending' && r.pendingExpiresAt.getTime() < now)
          .map((r) => ({ ...r }))
      },

      async countActiveReservations(tenantId, assetTypeId, day) {
        const now = Date.now()
        return target.reservations.filter(
          (r) =>
            r.tenantId === tenantId &&
            r.assetTypeId === assetTypeId &&
            r.period.startDay <= day &&
            r.period.endDay >= day &&
            (r.state === 'confirmed' || (r.state === 'pending' && r.pendingExpiresAt.getTime() > now)) &&
            (r.holdsReleasedFrom === null || r.holdsReleasedFrom.day >= day),
        ).length
      },

      async countActiveReservationsPerDay(tenantId, assetTypeId, startDay, endDay) {
        const now = Date.now()
        const counts = new Map<string, number>()
        for (const day of eachDayOfPeriod({ startDay, endDay })) {
          const count = target.reservations.filter(
            (r) =>
              r.tenantId === tenantId &&
              r.assetTypeId === assetTypeId &&
              r.period.startDay <= day &&
              r.period.endDay >= day &&
              (r.state === 'confirmed' || (r.state === 'pending' && r.pendingExpiresAt.getTime() > now)) &&
              (r.holdsReleasedFrom === null || r.holdsReleasedFrom.day >= day),
          ).length
          if (count > 0) counts.set(day, count)
        }
        return counts
      },

      async listActivityPerDay(tenantId, assetTypeId, startDay, endDay) {
        const now = Date.now()
        const activity = new Map<string, DayActivity>()
        for (const day of eachDayOfPeriod({ startDay, endDay })) {
          for (const r of target.reservations) {
            if (
              r.tenantId !== tenantId ||
              r.assetTypeId !== assetTypeId ||
              r.period.startDay > day ||
              r.period.endDay < day ||
              !(r.state === 'confirmed' || (r.state === 'pending' && r.pendingExpiresAt.getTime() > now))
            ) {
              continue
            }
            addDayActivity(activity, day, {
              startMinute: r.period.startMinute ?? null,
              holdEndMinute: r.holdEndMinute,
              released: r.holdsReleasedFrom,
            })
          }
        }
        return activity
      },

      readRentablePoolCount: async (_tenantId, assetTypeId) => target.capacities.get(assetTypeId) ?? 0,

      readAssetTypeIdsWithPool: async () =>
        new Set([...target.capacities].filter(([, pool]) => pool > 0).map(([id]) => id)),

      async listReservationsStartingOn(tenantId, day) {
        return target.reservations
          .filter((r) => r.tenantId === tenantId && r.period.startDay === day && r.state === 'confirmed')
          .map((r) => ({ ...r }))
      },

      async listReservationsEndingOn(tenantId, day) {
        return target.reservations
          .filter((r) => r.tenantId === tenantId && r.period.endDay === day && r.state === 'confirmed')
          .map((r) => ({ ...r }))
      },

      async listReservationsEndedBefore(tenantId, day) {
        return target.reservations
          .filter((r) => r.tenantId === tenantId && r.period.endDay < day && r.state === 'confirmed')
          .map((r) => ({ ...r }))
      },

      async insertNoShowResolution(tenantId, resolution) {
        if (
          target.noShowResolutions.some(
            (r) => r.tenantId === tenantId && r.reservationId === resolution.reservationId,
          )
        ) {
          return null
        }
        const recorded = { ...resolution, tenantId, resolvedAt: new Date().toISOString() }
        target.noShowResolutions.push(recorded)
        const { tenantId: _tenant, ...rest } = recorded
        return rest
      },

      async listResolvedNoShowReservationIds(tenantId) {
        return new Set(
          target.noShowResolutions.filter((r) => r.tenantId === tenantId).map((r) => r.reservationId),
        )
      },

      async listReservationsStartedOnOrBefore(tenantId, day) {
        return target.reservations
          .filter((r) => r.tenantId === tenantId && r.period.startDay <= day && r.state === 'confirmed')
          .map((r) => ({ ...r }))
      },

      async transaction(fn) {
        const snapshot = cloneState(target)
        const getRentableCount: CapacitySource = async (_tenantId, assetTypeId) =>
          target.capacities.get(assetTypeId) ?? 0
        try {
          return await fn(build(target), getRentableCount)
        } catch (err) {
          Object.assign(target, cloneState(snapshot))
          throw err
        }
      },
    }
  }

  return build(state)
}
