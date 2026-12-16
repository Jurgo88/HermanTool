// Availability & Reservation's data access, kept behind a narrow
// interface so the domain logic in ./reservation.ts is testable without a
// database (Part 4 §14.2), mirroring Asset Registry's repository shape.
// Every method takes `tenantId` as its first parameter (FR-33).
import type postgres from 'postgres'
import type { MonetaryAmount, TenantId } from '../_shared'
import { createPostgresAssetRegistryRepository } from '../asset-registry'
import { createPostgresCatalogRepository } from '../catalog'
import { formatRentalDay, type HoldsRelease, type RentalPeriod } from './rental-period'
import type {
  NoShowOutcome,
  NoShowResolution,
  PaymentMethod,
  Reservation,
  ReservationGroup,
  ReservationState,
} from './types'

// Bound to the SAME transaction as every other call made through the
// `repo` handed to the same `transaction()` callback — never a second
// connection. This is the published-interface seam D-02 requires:
// Availability & Reservation never selects from `assets` directly, and
// domain logic (./reservation.ts) never imports Asset Registry's
// Postgres factory itself, so it stays testable with a fake capacity
// source instead of a database (Part 4 §16 D-33).
export type CapacitySource = (tenantId: TenantId, assetTypeId: number) => Promise<number>

export interface NewReservation {
  reservationGroupId: number
  assetTypeId: number
  period: RentalPeriod
  pendingExpiresAt: Date
  // #238: recorded as given; null when the caller has none.
  dayRate: MonetaryAmount | null
  // D-76: the hold end of an intra-day Reservation; null for a day one.
  holdEndMinute: number | null
}

// D-76 read side: what is active on one AssetType per day — the number of
// day Reservations, and each intra-day Reservation's held interval.
export interface DayActivity {
  dayReservations: number
  intraDay: { startMinute: number; holdEndMinute: number }[]
}

export interface AvailabilityReservationRepository {
  insertReservationGroup(tenantId: TenantId, paymentMethod?: PaymentMethod): Promise<ReservationGroup>
  getReservationGroup(tenantId: TenantId, id: number): Promise<ReservationGroup | null>
  listReservationsForGroup(tenantId: TenantId, reservationGroupId: number): Promise<Reservation[]>

  // D-35, F1 KNOWN GAP: records that `termsVersion` was accepted now.
  // Overwrites any prior acceptance on the same group (re-accepting a
  // changed version) rather than keeping a history — ReservationGroup
  // has "no status of its own" (D-13) and this is a current-state fact,
  // not an append-only evidentiary record like Handover & Possession's
  // attestations (D-10 scopes append-only history to Possession/
  // condition/attestation facts specifically). Returns null if no
  // ReservationGroup exists for this Tenant with this id.
  recordTermsAcceptance(
    tenantId: TenantId,
    reservationGroupId: number,
    termsVersion: string,
  ): Promise<ReservationGroup | null>

  getReservation(tenantId: TenantId, id: number): Promise<Reservation | null>
  insertReservation(tenantId: TenantId, params: NewReservation): Promise<Reservation>

  // Transitions a Reservation's state, guarded by the state it must
  // currently be in (an optimistic-lock-style guard, so a caller can
  // never silently clobber a state it didn't observe). Returns null if
  // the guard didn't match — already transitioned by someone else — the
  // caller decides what that means; this method never throws for it.
  transitionReservationState(
    tenantId: TenantId,
    id: number,
    params: { from: ReservationState; to: ReservationState },
  ): Promise<Reservation | null>

  // D-33 holds mechanism. Private to this context — not exported from
  // ./index.ts. Atomic conditional increment: succeeds only if
  // held_count was strictly below `capacity` at the moment of the
  // upsert, whether or not a row already existed for (tenantId,
  // assetTypeId, day). `capacity` must be read from Asset Registry's
  // published interface bound to the SAME transaction as this call (see
  // `transaction` below and ./reservation.ts).
  //
  // D-76: per 30-minute slot. Increments every given slot of `day` by one,
  // each with the same per-row guard; succeeds only if every slot was
  // below `capacity`. When any slot is full, the slots it did increment
  // are taken back before returning false, so a retry after reaping
  // starts from the same counts.
  tryIncrementHolds(
    tenantId: TenantId,
    assetTypeId: number,
    day: string,
    slots: number[],
    capacity: number,
  ): Promise<boolean>

  // Releases one day's held slots (Cancelled/Expired release, D-33, D-76).
  // Never takes held_count below zero — the migration's check constraint
  // is the backstop, but callers should never call this more than once
  // per day per Reservation.
  decrementHolds(tenantId: TenantId, assetTypeId: number, day: string, slots: number[]): Promise<void>

  // D-84: records where a Confirmed Reservation stops holding capacity.
  // Conditional — only while none is recorded — so it is written once;
  // null when another request recorded it first or the Reservation is not
  // Confirmed. The caller decrements the freed slots in the same transaction.
  recordHoldsRelease(tenantId: TenantId, reservationId: number, release: HoldsRelease): Promise<Reservation | null>

  // D-33 reap-on-contention: finds a Pending Reservation covering `day`
  // whose pending_expires_at has already passed — a candidate to reap
  // before refusing a new hold attempt. Uses Postgres's own `now()`
  // (transaction-consistent), not an injected clock — see
  // ./reservation.ts's module doc for why that's the correct seam.
  findStalePendingReservationForDay(
    tenantId: TenantId,
    assetTypeId: number,
    day: string,
  ): Promise<Reservation | null>

  // D-25 §14.2 / Finding 3: the proactive sweep's read side. Every
  // Pending Reservation for the Tenant whose window has already lapsed —
  // across all AssetTypes and days, not just one contended day. Real
  // Postgres `now()`, same reasoning as findStalePendingReservationForDay.
  findStalePendingReservations(tenantId: TenantId): Promise<Reservation[]>

  // FR-03's read-side availability — independent of the D-33 holds
  // counter (see ./index.ts's module doc for why these are two distinct
  // computations). Lazy expiry (D-25): a Pending row whose
  // pending_expires_at has passed is excluded here even if no sweep has
  // flipped its state column yet.
  countActiveReservations(tenantId: TenantId, assetTypeId: number, day: string): Promise<number>

  // The same count for every day of [startDay, endDay] in one query, so a
  // month calendar is one round trip and not thirty. A day with no active
  // Reservation is absent from the map.
  countActiveReservationsPerDay(
    tenantId: TenantId,
    assetTypeId: number,
    startDay: string,
    endDay: string,
  ): Promise<Map<string, number>>

  // D-76: the active day and intra-day Reservations per day of [startDay,
  // endDay], same lazy expiry. A day with nothing active is absent.
  listActivityPerDay(
    tenantId: TenantId,
    assetTypeId: number,
    startDay: string,
    endDay: string,
  ): Promise<Map<string, DayActivity>>

  // The D-38 pool for a display read (S-02 calendar, FR-03), on the plain
  // connection. Never the capacity bound of a hold: that one must come from
  // `transaction` (D-33).
  readRentablePoolCount: CapacitySource

  // D-87: which AssetTypes have any unit in the pool, for the browse list
  // (one read, not one per AssetType). Display only, like the above.
  readAssetTypeIdsWithPool(tenantId: TenantId): Promise<Set<number>>

  // FR-42: "today's pickups" — Confirmed Reservations whose RentalPeriod
  // begins on `day`. Only Confirmed: a Pending Reservation starting today
  // is not a real commitment yet (unpaid), and Cancelled/Expired ones
  // never were one.
  listReservationsStartingOn(tenantId: TenantId, day: string): Promise<Reservation[]>

  // FR-42: "today's returns" — Confirmed Reservations whose RentalPeriod
  // ends on `day`. The caller (server/utils/operator-counter-views.ts)
  // cross-references Handover & Possession to exclude ones already
  // handed back — this method only knows the commercial clock, never the
  // physical one (P1). Reused as-is by A-08/FR-32's return-reminder
  // dispatch (server/utils/return-reminder-dispatch.ts, issue #35) — same
  // candidate set, different consumer.
  listReservationsEndingOn(tenantId: TenantId, day: string): Promise<Reservation[]>

  // FR-28/D-17: Overdue candidates — Confirmed Reservations whose
  // RentalPeriod ended strictly before `day`. The caller
  // (server/utils/overdue-noshow-views.ts) cross-references Handover &
  // Possession's RentalAgreement.handoverInAt to find which of these are
  // genuinely still out (Overdue is Possession that outlived its
  // Reservation, not the Reservation's own state).
  listReservationsEndedBefore(tenantId: TenantId, day: string): Promise<Reservation[]>

  // FR-28/D-17: NoShow candidates — Confirmed Reservations whose
  // RentalPeriod began on or before `day`. The caller cross-references
  // Handover & Possession to exclude ones already handed out — a NoShow
  // is a Reservation whose period began WITHOUT a HandoverOut, and stays
  // one for as long as no HandoverOut exists, however many days have
  // passed since (D-17: no automatic timeout, no escalation).
  listReservationsStartedOnOrBefore(tenantId: TenantId, day: string): Promise<Reservation[]>

  // D-92: the NoShow resolution, once per Reservation — null when one is
  // already recorded (the unique constraint decides, not a prior read).
  insertNoShowResolution(
    tenantId: TenantId,
    resolution: Omit<NoShowResolution, 'resolvedAt'>,
  ): Promise<NoShowResolution | null>

  // D-92: Reservations whose NoShow is resolved — they leave the NoShow lists.
  listResolvedNoShowReservationIds(tenantId: TenantId): Promise<Set<number>>

  // D-57: for each given AssetType that is an Accessory, its principals —
  // read through Catalog's published interface (A&R is downstream of
  // Catalog), same composition as getRentablePoolCount below.
  getAccessoryPrincipals(tenantId: TenantId, assetTypeIds: number[]): Promise<Map<number, number[]>>

  // Runs `fn` against a repository bound to a single transaction, and
  // also hands back a `getRentablePoolCount` bound to that SAME transaction
  // (Part 4 §16 D-33) — Availability & Reservation's capacity read and
  // its hold increment must never straddle two connections. Unlike
  // Asset Registry's `transaction`, this context composes a second
  // context's published repository here, at the infrastructure layer;
  // domain logic (./reservation.ts) only ever sees the narrow
  // CapacitySource function, never a raw connection handle, so it stays
  // fakeable in unit tests without a database.
  transaction<T>(fn: (repo: AvailabilityReservationRepository, getRentablePoolCount: CapacitySource) => Promise<T>): Promise<T>
}

interface ReservationGroupRow {
  id: number
  tenant_id: string
  payment_method: PaymentMethod
  created_at: Date
  terms_version: string | null
  terms_accepted_at: Date | null
}

function mapReservationGroup(row: ReservationGroupRow): ReservationGroup {
  return {
    id: row.id,
    tenantId: row.tenant_id as TenantId,
    paymentMethod: row.payment_method,
    createdAt: row.created_at,
    termsVersion: row.terms_version,
    termsAcceptedAt: row.terms_accepted_at,
  }
}

interface ReservationRow {
  id: number
  tenant_id: string
  reservation_group_id: number
  asset_type_id: number
  start_day: Date
  end_day: Date
  state: ReservationState
  pending_expires_at: Date
  created_at: Date
  state_changed_at: Date
  day_rate_cents: number | null
  day_rate_currency: MonetaryAmount['currency'] | null
  // D-76; undefined on a database one expand step behind (D-30).
  start_minute?: number | null
  end_minute?: number | null
  hold_end_minute?: number | null
  // D-84; undefined on a database one expand step behind (D-30).
  holds_released_day?: Date | null
  holds_released_minute?: number | null
}

function mapReservation(row: ReservationRow): Reservation {
  return {
    id: row.id,
    tenantId: row.tenant_id as TenantId,
    reservationGroupId: row.reservation_group_id,
    assetTypeId: row.asset_type_id,
    period: {
      startDay: formatRentalDay(row.start_day),
      endDay: formatRentalDay(row.end_day),
      ...(row.start_minute != null && row.end_minute != null
        ? { startMinute: row.start_minute, endMinute: row.end_minute }
        : {}),
    },
    state: row.state,
    pendingExpiresAt: row.pending_expires_at,
    createdAt: row.created_at,
    stateChangedAt: row.state_changed_at,
    dayRate:
      row.day_rate_cents === null || row.day_rate_currency === null
        ? null
        : { amount: row.day_rate_cents, currency: row.day_rate_currency },
    holdEndMinute: row.hold_end_minute ?? null,
    holdsReleasedFrom:
      row.holds_released_day != null && row.holds_released_minute != null
        ? { day: formatRentalDay(row.holds_released_day), minute: row.holds_released_minute }
        : null,
  }
}

// D-76, D-84: adds one active Reservation's use of `day` to that day's
// activity, as the slots it still holds — a released day Reservation holds
// only [0, release) on its release day and nothing after.
export function addDayActivity(
  activity: Map<string, DayActivity>,
  day: string,
  hold: { startMinute: number | null; holdEndMinute: number | null; released: HoldsRelease | null },
): void {
  const { released } = hold
  if (released && day > released.day) return
  const entry = activity.get(day) ?? { dayReservations: 0, intraDay: [] }
  const isDay = hold.startMinute == null || hold.holdEndMinute == null
  const start = isDay ? 0 : hold.startMinute!
  const end = isDay ? 24 * 60 : hold.holdEndMinute!
  const cut = released && day === released.day ? Math.min(end, released.minute) : end
  if (cut <= start) return
  if (isDay && cut === end) entry.dayReservations += 1
  else entry.intraDay.push({ startMinute: start, holdEndMinute: cut })
  activity.set(day, entry)
}

export function createPostgresAvailabilityReservationRepository(
  sql: postgres.Sql | postgres.TransactionSql,
): AvailabilityReservationRepository {
  return {
    async insertReservationGroup(tenantId, paymentMethod = 'online') {
      const rows = await sql<ReservationGroupRow[]>`
        insert into reservation_groups (tenant_id, payment_method)
        values (${tenantId}, ${paymentMethod}) returning *
      `
      return mapReservationGroup(rows[0]!)
    },

    async getReservationGroup(tenantId, id) {
      const rows = await sql<ReservationGroupRow[]>`
        select * from reservation_groups where tenant_id = ${tenantId} and id = ${id}
      `
      return rows[0] ? mapReservationGroup(rows[0]) : null
    },

    async recordTermsAcceptance(tenantId, reservationGroupId, termsVersion) {
      const rows = await sql<ReservationGroupRow[]>`
        update reservation_groups
        set terms_version = ${termsVersion}, terms_accepted_at = now()
        where tenant_id = ${tenantId} and id = ${reservationGroupId}
        returning *
      `
      return rows[0] ? mapReservationGroup(rows[0]) : null
    },

    async listReservationsForGroup(tenantId, reservationGroupId) {
      const rows = await sql<ReservationRow[]>`
        select * from reservations
        where tenant_id = ${tenantId} and reservation_group_id = ${reservationGroupId}
        order by id
      `
      return rows.map(mapReservation)
    },

    async getReservation(tenantId, id) {
      const rows = await sql<ReservationRow[]>`
        select * from reservations where tenant_id = ${tenantId} and id = ${id}
      `
      return rows[0] ? mapReservation(rows[0]) : null
    },

    async insertReservation(
      tenantId,
      { reservationGroupId, assetTypeId, period, pendingExpiresAt, dayRate, holdEndMinute },
    ) {
      const rows = await sql<ReservationRow[]>`
        insert into reservations (
          tenant_id, reservation_group_id, asset_type_id, start_day, end_day, pending_expires_at,
          day_rate_cents, day_rate_currency, start_minute, end_minute, hold_end_minute
        ) values (
          ${tenantId}, ${reservationGroupId}, ${assetTypeId},
          ${period.startDay}, ${period.endDay}, ${pendingExpiresAt},
          ${dayRate?.amount ?? null}, ${dayRate?.currency ?? null},
          ${period.startMinute ?? null}, ${period.endMinute ?? null}, ${holdEndMinute}
        )
        returning *
      `
      return mapReservation(rows[0]!)
    },

    async transitionReservationState(tenantId, id, { from, to }) {
      const rows = await sql<ReservationRow[]>`
        update reservations
        set state = ${to}, state_changed_at = now()
        where tenant_id = ${tenantId} and id = ${id} and state = ${from}
        returning *
      `
      return rows[0] ? mapReservation(rows[0]) : null
    },

    async tryIncrementHolds(tenantId, assetTypeId, day, slots, capacity) {
      if (slots.length === 0) return true
      // D-33's guard, unchanged, per slot row (D-76). The `select ... where
      // 0 < capacity` guards the no-existing-row path (a plain `values`
      // insert would ignore capacity on first touch); the `on conflict ...
      // where` guards the existing-row path. A slot whose guard fails is
      // simply not returned.
      const rows = await sql<{ slot: number }[]>`
        insert into asset_type_slot_holds (tenant_id, asset_type_id, rental_day, slot, held_count)
        select ${tenantId}, ${assetTypeId}, ${day}, s.slot, 1
        from unnest(${slots}::smallint[]) as s(slot)
        where 0 < ${capacity}
        on conflict (tenant_id, asset_type_id, rental_day, slot)
        do update set held_count = asset_type_slot_holds.held_count + 1
        where asset_type_slot_holds.held_count < ${capacity}
        returning slot
      `
      if (rows.length === slots.length) return true
      // Some slot was full: take back the ones this call incremented.
      const taken = rows.map((row) => row.slot)
      if (taken.length > 0) {
        await sql`
          update asset_type_slot_holds
          set held_count = held_count - 1
          where tenant_id = ${tenantId} and asset_type_id = ${assetTypeId} and rental_day = ${day}
            and slot = any(${taken}::smallint[]) and held_count > 0
        `
      }
      return false
    },

    async recordHoldsRelease(tenantId, reservationId, release) {
      const rows = await sql<ReservationRow[]>`
        update reservations
        set holds_released_day = ${release.day}, holds_released_minute = ${release.minute}
        where tenant_id = ${tenantId} and id = ${reservationId}
          and state = 'confirmed' and holds_released_day is null
        returning *
      `
      return rows[0] ? mapReservation(rows[0]) : null
    },

    async decrementHolds(tenantId, assetTypeId, day, slots) {
      if (slots.length === 0) return
      await sql`
        update asset_type_slot_holds
        set held_count = held_count - 1
        where tenant_id = ${tenantId} and asset_type_id = ${assetTypeId} and rental_day = ${day}
          and slot = any(${slots}::smallint[]) and held_count > 0
      `
    },

    async findStalePendingReservationForDay(tenantId, assetTypeId, day) {
      const rows = await sql<ReservationRow[]>`
        select * from reservations
        where tenant_id = ${tenantId} and asset_type_id = ${assetTypeId}
          and state = 'pending' and pending_expires_at < now()
          and start_day <= ${day} and end_day >= ${day}
        limit 1
      `
      return rows[0] ? mapReservation(rows[0]) : null
    },

    async findStalePendingReservations(tenantId) {
      const rows = await sql<ReservationRow[]>`
        select * from reservations
        where tenant_id = ${tenantId} and state = 'pending' and pending_expires_at < now()
        order by id
      `
      return rows.map(mapReservation)
    },

    async countActiveReservations(tenantId, assetTypeId, day) {
      const rows = await sql<{ count: string }[]>`
        select count(*)::text as count from reservations
        where tenant_id = ${tenantId} and asset_type_id = ${assetTypeId}
          and start_day <= ${day} and end_day >= ${day}
          and (state = 'confirmed' or (state = 'pending' and pending_expires_at > now()))
          -- D-84: after its release day a released Reservation holds nothing.
          and (holds_released_day is null or holds_released_day >= ${day}::date)
      `
      return Number(rows[0]!.count)
    },

    async countActiveReservationsPerDay(tenantId, assetTypeId, startDay, endDay) {
      const rows = await sql<{ day: string; count: string }[]>`
        select g.ts::date::text as day, count(*)::text as count
        from generate_series(${startDay}::date, ${endDay}::date, interval '1 day') as g(ts)
        join reservations r
          on r.start_day <= g.ts::date and r.end_day >= g.ts::date
        where r.tenant_id = ${tenantId} and r.asset_type_id = ${assetTypeId}
          and (r.state = 'confirmed' or (r.state = 'pending' and r.pending_expires_at > now()))
          and (r.holds_released_day is null or r.holds_released_day >= g.ts::date)
        group by g.ts
      `
      return new Map(rows.map((row) => [row.day, Number(row.count)]))
    },

    async listActivityPerDay(tenantId, assetTypeId, startDay, endDay) {
      const rows = await sql<
        {
          day: string
          start_minute: number | null
          hold_end_minute: number | null
          holds_released_day: string | null
          holds_released_minute: number | null
        }[]
      >`
        select g.ts::date::text as day, r.start_minute, r.hold_end_minute,
          r.holds_released_day::text as holds_released_day, r.holds_released_minute
        from generate_series(${startDay}::date, ${endDay}::date, interval '1 day') as g(ts)
        join reservations r
          on r.start_day <= g.ts::date and r.end_day >= g.ts::date
        where r.tenant_id = ${tenantId} and r.asset_type_id = ${assetTypeId}
          and (r.state = 'confirmed' or (r.state = 'pending' and r.pending_expires_at > now()))
      `
      const activity = new Map<string, DayActivity>()
      for (const row of rows) {
        addDayActivity(activity, row.day, {
          startMinute: row.start_minute,
          holdEndMinute: row.hold_end_minute,
          released:
            row.holds_released_day != null && row.holds_released_minute != null
              ? { day: row.holds_released_day, minute: row.holds_released_minute }
              : null,
        })
      }
      return activity
    },

    readRentablePoolCount: (tenantId, assetTypeId) =>
      createPostgresAssetRegistryRepository(sql).getRentablePoolCount(tenantId, assetTypeId),

    readAssetTypeIdsWithPool: (tenantId) =>
      createPostgresAssetRegistryRepository(sql).listAssetTypeIdsWithPool(tenantId),

    async listReservationsStartingOn(tenantId, day) {
      const rows = await sql<ReservationRow[]>`
        select * from reservations
        where tenant_id = ${tenantId} and start_day = ${day} and state = 'confirmed'
        order by id
      `
      return rows.map(mapReservation)
    },

    async listReservationsEndingOn(tenantId, day) {
      const rows = await sql<ReservationRow[]>`
        select * from reservations
        where tenant_id = ${tenantId} and end_day = ${day} and state = 'confirmed'
        order by id
      `
      return rows.map(mapReservation)
    },

    async listReservationsEndedBefore(tenantId, day) {
      const rows = await sql<ReservationRow[]>`
        select * from reservations
        where tenant_id = ${tenantId} and end_day < ${day} and state = 'confirmed'
        order by id
      `
      return rows.map(mapReservation)
    },

    async insertNoShowResolution(tenantId, { reservationId, outcome, note, operatorId }) {
      const rows = await sql<
        { reservation_id: number; outcome: NoShowOutcome; note: string; operator_id: string; resolved_at: Date }[]
      >`
        insert into no_show_resolutions (tenant_id, reservation_id, outcome, note, operator_id)
        values (${tenantId}, ${reservationId}, ${outcome}, ${note}, ${operatorId})
        on conflict (tenant_id, reservation_id) do nothing
        returning reservation_id, outcome, note, operator_id, resolved_at
      `
      const row = rows[0]
      return row
        ? {
            reservationId: Number(row.reservation_id),
            outcome: row.outcome,
            note: row.note,
            operatorId: row.operator_id,
            resolvedAt: new Date(row.resolved_at).toISOString(),
          }
        : null
    },

    async listResolvedNoShowReservationIds(tenantId) {
      const rows = await sql<{ reservation_id: number }[]>`
        select reservation_id from no_show_resolutions where tenant_id = ${tenantId}
      `
      return new Set(rows.map((row) => Number(row.reservation_id)))
    },

    async listReservationsStartedOnOrBefore(tenantId, day) {
      const rows = await sql<ReservationRow[]>`
        select * from reservations
        where tenant_id = ${tenantId} and start_day <= ${day} and state = 'confirmed'
        order by id
      `
      return rows.map(mapReservation)
    },

    async getAccessoryPrincipals(tenantId, assetTypeIds) {
      return createPostgresCatalogRepository(sql).getAccessoryPrincipals(tenantId, assetTypeIds)
    },

    async transaction<T>(
      fn: (repo: AvailabilityReservationRepository, getRentablePoolCount: CapacitySource) => Promise<T>,
    ) {
      // See Asset Registry's repository for why this guard exists:
      // `TransactionSql` has no `.begin()` (nested transactions use
      // `savepoint()`), and nothing here ever calls `.transaction()` on
      // an already-transaction-bound repo — this makes that a checked
      // invariant instead of a silent runtime failure.
      if (!('begin' in sql)) {
        throw new Error('Nested transactions are not supported — this repository is already bound to one.')
      }
      // See Asset Registry's repository for why the cast is needed:
      // postgres.js's begin<T> returns Promise<UnwrapPromiseArray<T>>,
      // which is the same type as Promise<T> for every actual callback
      // here (none return arrays) but not provably so for an arbitrary
      // generic T.
      return sql.begin((trx) => {
        // D-38 (IR-01): the capacity bound is the rentable POOL, not the
        // literal count of Assets in `rentable` status — see Asset
        // Registry's getRentablePoolCount for why.
        const getRentablePoolCount: CapacitySource = (tenantId, assetTypeId) =>
          createPostgresAssetRegistryRepository(trx).getRentablePoolCount(tenantId, assetTypeId)
        return fn(createPostgresAvailabilityReservationRepository(trx), getRentablePoolCount)
      }) as Promise<T>
    },
  }
}
