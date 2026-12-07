// Integration tests for the Availability & Reservation migration
// (supabase/migrations/20260728120000_availability_reservation_foundation.sql)
// against a real Postgres, through the same transaction-pooler
// configuration production uses (createDatabaseClient sets
// prepare: false) — deliberate, since a plain direct-connection test
// would miss exactly the class of bug (pooler-incompatible session
// state, prepared-statement mismatch) this migration exists to avoid.
//
// The centrepiece is OQ #23: two genuinely concurrent hold attempts on
// the last unit of an AssetType for the same day — exactly one must
// succeed. "Genuinely concurrent" here means adversarially interleaved
// via a test-only hook (Attempt A pauses after reading capacity but
// before its atomic increment; Attempt B is allowed to run to full
// completion; only then is A released) — this proves the atomic UPSERT
// re-checks the row's CURRENT state at increment time rather than
// trusting a stale earlier read, which a naive read-then-write
// implementation would get wrong even though it might pass a test that
// only relies on network-timing luck.
//
// Self-skips when NUXT_DATABASE_URL is not set, matching every other
// integration suite in this repo.
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest'
import type postgres from 'postgres'
import { createDatabaseClient } from '../../../../server/utils/db'
import { createMonetaryAmount, type TenantId } from '../../../../server/contexts/_shared'
import { createPostgresReportingSource } from '../../../../server/utils/statistics-source'
import { createPostgresAvailabilityReservationRepository } from '../../../../server/contexts/availability-reservation/repository'
import {
  cancelReservation,
  checkoutReservationGroup,
  confirmReservationGroup,
  getAvailableCount,
  recordTermsAcceptance,
  sweepExpiredReservations,
} from '../../../../server/contexts/availability-reservation/reservation'
import { AssetTypeUnavailableError } from '../../../../server/contexts/availability-reservation/types'

const databaseUrl = process.env.NUXT_DATABASE_URL ?? ''

describe.skipIf(!databaseUrl)('Availability & Reservation migration (integration)', () => {
  let sql: postgres.Sql
  let tenantId: TenantId
  let operatorId: string
  let hammerTypeId: number
  let scaffoldTypeId: number

  async function seedRentableAssets(assetTypeId: number, count: number): Promise<void> {
    await seedAssetsWithStatus(assetTypeId, 'rentable', count)
  }

  async function seedAssetsWithStatus(assetTypeId: number, status: string, count: number): Promise<void> {
    for (let i = 0; i < count; i++) {
      await sql`
        insert into assets (
          tenant_id, asset_type_id, status, registered_by_operator_id, status_changed_by_operator_id
        ) values (${tenantId}, ${assetTypeId}, ${status}, ${operatorId}, ${operatorId})
      `
    }
  }

  beforeEach(async () => {
    sql = createDatabaseClient(databaseUrl)

    await sql`truncate table reservations, reservation_groups, asset_type_day_holds, asset_type_slot_holds restart identity cascade`
    await sql`truncate table asset_status_events, asset_tags, assets, asset_types restart identity cascade`

    const [{ id: seededTenantId }] = await sql<
      { id: string }[]
    >`select id from tenants order by created_at limit 1`
    tenantId = seededTenantId as TenantId

    const [{ id: seededOperatorId }] = await sql<
      { id: string }[]
    >`select id from operators order by created_at limit 1`
    operatorId = seededOperatorId

    const [{ id: hammerId }] = await sql<{ id: number }[]>`
      insert into asset_types (tenant_id) values (${tenantId}) returning id
    `
    hammerTypeId = hammerId
    const [{ id: scaffoldId }] = await sql<{ id: number }[]>`
      insert into asset_types (tenant_id) values (${tenantId}) returning id
    `
    scaffoldTypeId = scaffoldId
  })

  afterEach(async () => {
    await sql?.end()
  })

  afterAll(async () => {
    // no shared connection kept open across the suite (each test opens
    // its own via beforeEach), nothing to close here.
  })

  it('has RLS enabled with no policies on the reservation tables, slot holds included (D-76)', async () => {
    const rows = await sql<{ relrowsecurity: boolean; relname: string }[]>`
      select relname, relrowsecurity from pg_class
      where relname in ('reservation_groups', 'reservations', 'asset_type_day_holds', 'asset_type_slot_holds')
    `
    expect(rows).toHaveLength(4)
    expect(rows.every((r) => r.relrowsecurity)).toBe(true)

    const policyCount = await sql<{ count: string }[]>`
      select count(*)::text as count from pg_policies
      where tablename in ('reservation_groups', 'reservations', 'asset_type_day_holds', 'asset_type_slot_holds')
    `
    expect(policyCount[0]?.count).toBe('0')
  })

  it('enforces end_day >= start_day at the database level (A-05)', async () => {
    const [{ id: groupId }] = await sql<{ id: number }[]>`
      insert into reservation_groups (tenant_id) values (${tenantId}) returning id
    `
    await expect(
      sql`
        insert into reservations (
          tenant_id, reservation_group_id, asset_type_id, start_day, end_day, pending_expires_at
        ) values (${tenantId}, ${groupId}, ${hammerTypeId}, '2026-03-07', '2026-03-05', now())
      `,
    ).rejects.toThrow()
  })

  it('OQ #23 — two genuinely concurrent hold attempts on the last unit: exactly one succeeds', async () => {
    await seedRentableAssets(hammerTypeId, 1)

    const day = '2026-03-05'
    let unblockA!: () => void
    const aGate = new Promise<void>((resolve) => {
      unblockA = resolve
    })

    const sqlA = createDatabaseClient(databaseUrl)
    const sqlB = createDatabaseClient(databaseUrl)
    const repoA = createPostgresAvailabilityReservationRepository(sqlA)
    const repoB = createPostgresAvailabilityReservationRepository(sqlB)

    try {
      const attemptA = checkoutReservationGroup(repoA, {
        tenantId,
        lines: [{ assetTypeId: hammerTypeId, period: { startDay: day, endDay: day } }],
        hooks: {
          // Pause here — after A has read capacity=1, before its atomic
          // increment — until B has been allowed to run to completion.
          afterCapacityRead: () => aGate,
        },
      })

      // Give A's first DB round trip (the capacity read) a chance to
      // actually reach the hook and start waiting on aGate before B
      // starts, so the two are provably interleaved rather than B
      // simply winning a race that never truly overlapped.
      await new Promise((resolve) => setTimeout(resolve, 50))

      const resultB = await checkoutReservationGroup(repoB, {
        tenantId,
        lines: [{ assetTypeId: hammerTypeId, period: { startDay: day, endDay: day } }],
      })
      expect(resultB.reservations[0]!.state).toBe('pending')

      unblockA()
      const resultA = await attemptA.then(
        (value) => ({ ok: true as const, value }),
        (err) => ({ ok: false as const, err }),
      )

      expect(resultA.ok).toBe(false)
      if (!resultA.ok) {
        expect(resultA.err).toBeInstanceOf(AssetTypeUnavailableError)
      }

      // Never both: exactly one Reservation exists for the day, and the
      // materialised counter reads exactly 1, never 2.
      const reservations = await sql<{ id: number }[]>`
        select id from reservations
        where tenant_id = ${tenantId} and asset_type_id = ${hammerTypeId}
          and start_day = ${day} and state = 'pending'
      `
      expect(reservations).toHaveLength(1)

      const holds = await sql<{ held_count: number }[]>`
        select max(held_count)::int as held_count from asset_type_slot_holds
        where tenant_id = ${tenantId} and asset_type_id = ${hammerTypeId} and rental_day = ${day}
      `
      expect(holds[0]?.held_count).toBe(1)
    } finally {
      await sqlA.end()
      await sqlB.end()
    }
  })

  it('D-76 — two concurrent overlapping hourly attempts on the last unit: exactly one succeeds, no slot over capacity', async () => {
    await seedRentableAssets(hammerTypeId, 1)

    const day = '2026-03-05'
    let unblockA!: () => void
    const aGate = new Promise<void>((resolve) => {
      unblockA = resolve
    })
    const sqlA = createDatabaseClient(databaseUrl)
    const sqlB = createDatabaseClient(databaseUrl)
    const repoA = createPostgresAvailabilityReservationRepository(sqlA)
    const repoB = createPostgresAvailabilityReservationRepository(sqlB)

    try {
      // A wants 09:00–11:00, B 10:00–12:00: they share 10:00–11:00.
      const attemptA = checkoutReservationGroup(repoA, {
        tenantId,
        lines: [{ assetTypeId: hammerTypeId, period: { startDay: day, endDay: day, startMinute: 540, endMinute: 660 } }],
        intraDay: { bufferMinutes: 30 },
        hooks: { afterCapacityRead: () => aGate },
      })
      await new Promise((resolve) => setTimeout(resolve, 50))

      const resultB = await checkoutReservationGroup(repoB, {
        tenantId,
        lines: [{ assetTypeId: hammerTypeId, period: { startDay: day, endDay: day, startMinute: 600, endMinute: 720 } }],
        intraDay: { bufferMinutes: 30 },
      })
      expect(resultB.reservations[0]).toMatchObject({
        period: { startMinute: 600, endMinute: 720 },
        holdEndMinute: 750,
      })

      unblockA()
      const resultA = await attemptA.then(
        (value) => ({ ok: true as const, value }),
        (err) => ({ ok: false as const, err }),
      )
      expect(resultA.ok).toBe(false)
      if (!resultA.ok) expect(resultA.err).toBeInstanceOf(AssetTypeUnavailableError)

      // A's partial increments were taken back: only B's slots are held.
      const slots = await sql<{ slot: number; held_count: number }[]>`
        select slot, held_count from asset_type_slot_holds
        where tenant_id = ${tenantId} and asset_type_id = ${hammerTypeId} and rental_day = ${day}
          and held_count > 0
        order by slot
      `
      expect(slots).toEqual([20, 21, 22, 23, 24].map((slot) => ({ slot, held_count: 1 })))
    } finally {
      await sqlA.end()
      await sqlB.end()
    }
  })

  it('D-76 — hourly rentals of one unit at different times share a day; a day rental then cannot', async () => {
    await seedRentableAssets(hammerTypeId, 1)
    const repo = createPostgresAvailabilityReservationRepository(sql)
    const day = '2026-03-05'
    const book = (period: { startDay: string; endDay: string; startMinute?: number; endMinute?: number }) =>
      checkoutReservationGroup(repo, {
        tenantId,
        lines: [{ assetTypeId: hammerTypeId, period }],
        intraDay: { bufferMinutes: 30 },
      })

    await book({ startDay: day, endDay: day, startMinute: 480, endMinute: 600 })
    await book({ startDay: day, endDay: day, startMinute: 630, endMinute: 720 })
    await expect(book({ startDay: day, endDay: day })).rejects.toThrow(AssetTypeUnavailableError)

    const [row] = await sql<{ start_minute: number; end_minute: number; hold_end_minute: number }[]>`
      select start_minute, end_minute, hold_end_minute from reservations
      where tenant_id = ${tenantId} and start_minute = 630
    `
    expect(row).toEqual({ start_minute: 630, end_minute: 720, hold_end_minute: 750 })
  })

  it('reaps a stale unswept Pending before refusing a contended day, against real Postgres (D-33, D-25)', async () => {
    await seedRentableAssets(hammerTypeId, 1)
    const day = '2026-03-05'
    const repo = createPostgresAvailabilityReservationRepository(sql)

    const past = new Date(Date.now() - 45 * 60_000)
    const { reservations: stale } = await checkoutReservationGroup(repo, {
      tenantId,
      lines: [{ assetTypeId: hammerTypeId, period: { startDay: day, endDay: day } }],
      now: past,
    })

    const { reservations: fresh } = await checkoutReservationGroup(repo, {
      tenantId,
      lines: [{ assetTypeId: hammerTypeId, period: { startDay: day, endDay: day } }],
    })

    expect(fresh[0]!.state).toBe('pending')
    const staleRow = await sql<{ state: string }[]>`select state from reservations where id = ${stale[0]!.id}`
    expect(staleRow[0]?.state).toBe('expired')

    const holds = await sql<{ held_count: number }[]>`
      select max(held_count)::int as held_count from asset_type_slot_holds
      where tenant_id = ${tenantId} and asset_type_id = ${hammerTypeId} and rental_day = ${day}
    `
    expect(holds[0]?.held_count).toBe(1)
  })

  it('release-on-cancel frees the day for a subsequent checkout (D-13, W11 mechanics)', async () => {
    await seedRentableAssets(hammerTypeId, 1)
    const day = '2026-03-05'
    const repo = createPostgresAvailabilityReservationRepository(sql)

    const { reservations } = await checkoutReservationGroup(repo, {
      tenantId,
      lines: [{ assetTypeId: hammerTypeId, period: { startDay: day, endDay: day } }],
    })

    await cancelReservation(repo, { tenantId, reservationId: reservations[0]!.id })

    const holdsAfterCancel = await sql<{ held_count: number }[]>`
      select max(held_count)::int as held_count from asset_type_slot_holds
      where tenant_id = ${tenantId} and asset_type_id = ${hammerTypeId} and rental_day = ${day}
    `
    expect(holdsAfterCancel[0]?.held_count).toBe(0)

    const { reservations: rebooked } = await checkoutReservationGroup(repo, {
      tenantId,
      lines: [{ assetTypeId: hammerTypeId, period: { startDay: day, endDay: day } }],
    })
    expect(rebooked[0]!.state).toBe('pending')
  })

  it('rolls back every line of a multi-AssetType checkout when one line is unavailable (whole-checkout atomicity)', async () => {
    await seedRentableAssets(hammerTypeId, 1)
    // scaffoldTypeId deliberately has zero Rentable Assets.
    const repo = createPostgresAvailabilityReservationRepository(sql)

    await expect(
      checkoutReservationGroup(repo, {
        tenantId,
        lines: [
          { assetTypeId: hammerTypeId, period: { startDay: '2026-03-05', endDay: '2026-03-05' } },
          { assetTypeId: scaffoldTypeId, period: { startDay: '2026-03-05', endDay: '2026-03-05' } },
        ],
      }),
    ).rejects.toThrow(AssetTypeUnavailableError)

    const groups = await sql`select id from reservation_groups where tenant_id = ${tenantId}`
    expect(groups).toHaveLength(0)
    const holds = await sql<{ held_count: number }[]>`
      select max(held_count)::int as held_count from asset_type_slot_holds
      where tenant_id = ${tenantId} and asset_type_id = ${hammerTypeId} and rental_day = '2026-03-05'
    `
    // D-76: no slot row at all — max() over none is null.
    expect(holds[0]?.held_count ?? null).toBeNull()
  })

  it('D-38 (IR-01): an InPossession Asset still counts toward capacity — a HandoverOut must not reduce availability for other days', async () => {
    // Simulates the state right after a HandoverOut: the unit is out
    // (in_possession) and there are deliberately NO Rentable Assets of
    // this type at all. The old buggy capacity read (status =
    // 'rentable') would see capacity 0 and refuse this booking; the
    // pool read (D-38) must see capacity 1 and accept it.
    await seedAssetsWithStatus(hammerTypeId, 'in_possession', 1)
    const repo = createPostgresAvailabilityReservationRepository(sql)

    const { reservations } = await checkoutReservationGroup(repo, {
      tenantId,
      lines: [{ assetTypeId: hammerTypeId, period: { startDay: '2026-03-05', endDay: '2026-03-05' } }],
    })

    expect(reservations[0]!.state).toBe('pending')
  })

  it('D-38 (IR-01): Unavailable and Retired Assets are excluded from the pool', async () => {
    await seedAssetsWithStatus(hammerTypeId, 'unavailable', 1)
    await seedAssetsWithStatus(hammerTypeId, 'retired', 1)
    const repo = createPostgresAvailabilityReservationRepository(sql)

    await expect(
      checkoutReservationGroup(repo, {
        tenantId,
        lines: [{ assetTypeId: hammerTypeId, period: { startDay: '2026-03-05', endDay: '2026-03-05' } }],
      }),
    ).rejects.toThrow(AssetTypeUnavailableError)
  })

  it('D-38 (IR-01): the pool is Rentable + InPossession + UnderInspection, not any single status', async () => {
    await seedAssetsWithStatus(hammerTypeId, 'rentable', 1)
    await seedAssetsWithStatus(hammerTypeId, 'in_possession', 1)
    await seedAssetsWithStatus(hammerTypeId, 'under_inspection', 1)
    // Deliberately in the mix and must NOT count: excluded from the pool.
    await seedAssetsWithStatus(hammerTypeId, 'unavailable', 1)
    const repo = createPostgresAvailabilityReservationRepository(sql)
    const day = '2026-03-05'

    // Pool is exactly 3: three concurrent single-day bookings succeed...
    for (let i = 0; i < 3; i++) {
      const { reservations } = await checkoutReservationGroup(repo, {
        tenantId,
        lines: [{ assetTypeId: hammerTypeId, period: { startDay: day, endDay: day } }],
      })
      expect(reservations[0]!.state).toBe('pending')
    }

    // ...and a fourth is refused.
    await expect(
      checkoutReservationGroup(repo, {
        tenantId,
        lines: [{ assetTypeId: hammerTypeId, period: { startDay: day, endDay: day } }],
      }),
    ).rejects.toThrow(AssetTypeUnavailableError)
  })

  it('D-38 (IR-01): getAvailableCount (FR-03 read side) also uses the pool, not the literal Rentable count', async () => {
    await seedAssetsWithStatus(hammerTypeId, 'in_possession', 2)
    const repo = createPostgresAvailabilityReservationRepository(sql)

    const available = await repo.transaction(async (trxRepo, getRentablePoolCount) =>
      getAvailableCount(trxRepo, getRentablePoolCount, {
        tenantId,
        assetTypeId: hammerTypeId,
        day: '2026-03-05',
      }),
    )

    expect(available).toBe(2)
  })

  it('confirmReservationGroup re-acquires and confirms after Pending expiry, against real Postgres (D-37)', async () => {
    await seedRentableAssets(hammerTypeId, 1)
    const day = '2026-03-05'
    const repo = createPostgresAvailabilityReservationRepository(sql)

    const past = new Date(Date.now() - 45 * 60_000)
    const { group } = await checkoutReservationGroup(repo, {
      tenantId,
      lines: [{ assetTypeId: hammerTypeId, period: { startDay: day, endDay: day } }],
      now: past,
    })

    const confirmed = await confirmReservationGroup(repo, { tenantId, reservationGroupId: group.id })

    expect(confirmed[0]!.state).toBe('confirmed')
    const holds = await sql<{ held_count: number }[]>`
      select max(held_count)::int as held_count from asset_type_slot_holds
      where tenant_id = ${tenantId} and asset_type_id = ${hammerTypeId} and rental_day = ${day}
    `
    expect(holds[0]?.held_count).toBe(1)
  })

  it('sweepExpiredReservations expires lapsed Pending rows and releases their holds, against real Postgres (D-25 §14.2, FR-08)', async () => {
    await seedRentableAssets(hammerTypeId, 1)
    const day = '2026-03-05'
    const repo = createPostgresAvailabilityReservationRepository(sql)

    const past = new Date(Date.now() - 45 * 60_000)
    const { reservations: stale } = await checkoutReservationGroup(repo, {
      tenantId,
      lines: [{ assetTypeId: hammerTypeId, period: { startDay: day, endDay: day } }],
      now: past,
    })

    const swept = await sweepExpiredReservations(repo, { tenantId })

    expect(swept.map((r) => r.id)).toEqual([stale[0]!.id])
    expect(swept[0]!.state).toBe('expired')

    const holds = await sql<{ held_count: number }[]>`
      select max(held_count)::int as held_count from asset_type_slot_holds
      where tenant_id = ${tenantId} and asset_type_id = ${hammerTypeId} and rental_day = ${day}
    `
    expect(holds[0]?.held_count).toBe(0)

    // The day is genuinely free again afterwards, not just marked so.
    const { reservations: rebooked } = await checkoutReservationGroup(repo, {
      tenantId,
      lines: [{ assetTypeId: hammerTypeId, period: { startDay: day, endDay: day } }],
    })
    expect(rebooked[0]!.state).toBe('pending')
  })

  it('sweepExpiredReservations leaves a Pending Reservation whose window has not lapsed untouched', async () => {
    await seedRentableAssets(hammerTypeId, 1)
    const day = '2026-03-05'
    const repo = createPostgresAvailabilityReservationRepository(sql)

    const { reservations } = await checkoutReservationGroup(repo, {
      tenantId,
      lines: [{ assetTypeId: hammerTypeId, period: { startDay: day, endDay: day } }],
    })

    const swept = await sweepExpiredReservations(repo, { tenantId })

    expect(swept).toHaveLength(0)
    const stillPending = await sql<{ state: string }[]>`
      select state from reservations where id = ${reservations[0]!.id}
    `
    expect(stillPending[0]?.state).toBe('pending')
  })

  it('enforces paired presence of terms_version and terms_accepted_at at the database level (D-35)', async () => {
    await expect(
      sql`
        insert into reservation_groups (tenant_id, terms_version)
        values (${tenantId}, 'draft-1')
      `,
    ).rejects.toThrow()

    await expect(
      sql`
        insert into reservation_groups (tenant_id, terms_accepted_at)
        values (${tenantId}, now())
      `,
    ).rejects.toThrow()
  })

  it('recordTermsAcceptance persists the version and timestamp, against real Postgres (D-35)', async () => {
    await seedRentableAssets(hammerTypeId, 1)
    const repo = createPostgresAvailabilityReservationRepository(sql)

    const { group } = await checkoutReservationGroup(repo, {
      tenantId,
      lines: [{ assetTypeId: hammerTypeId, period: { startDay: '2026-03-05', endDay: '2026-03-05' } }],
    })

    const accepted = await recordTermsAcceptance(repo, {
      tenantId,
      reservationGroupId: group.id,
      termsVersion: 'draft-1',
    })

    expect(accepted.termsVersion).toBe('draft-1')
    expect(accepted.termsAcceptedAt).toBeInstanceOf(Date)

    const row = await sql<{ terms_version: string; terms_accepted_at: Date }[]>`
      select terms_version, terms_accepted_at from reservation_groups where id = ${group.id}
    `
    expect(row[0]?.terms_version).toBe('draft-1')
    expect(row[0]?.terms_accepted_at).toBeInstanceOf(Date)
  })

  it('FR-42: listReservationsStartingOn/EndingOn find only Confirmed Reservations on the exact boundary day', async () => {
    await seedRentableAssets(hammerTypeId, 3)
    const repo = createPostgresAvailabilityReservationRepository(sql)

    const { group: pickupGroup, reservations: pickupReservations } = await checkoutReservationGroup(repo, {
      tenantId,
      lines: [{ assetTypeId: hammerTypeId, period: { startDay: '2026-03-10', endDay: '2026-03-12' } }],
    })
    await recordTermsAcceptance(repo, { tenantId, reservationGroupId: pickupGroup.id, termsVersion: 'v1' })
    await confirmReservationGroup(repo, { tenantId, reservationGroupId: pickupGroup.id })

    // A Pending Reservation also starting 2026-03-10 — must NOT appear.
    await checkoutReservationGroup(repo, {
      tenantId,
      lines: [{ assetTypeId: hammerTypeId, period: { startDay: '2026-03-10', endDay: '2026-03-10' } }],
    })

    const { group: returnGroup, reservations: returnReservations } = await checkoutReservationGroup(repo, {
      tenantId,
      lines: [{ assetTypeId: hammerTypeId, period: { startDay: '2026-03-08', endDay: '2026-03-10' } }],
    })
    await recordTermsAcceptance(repo, { tenantId, reservationGroupId: returnGroup.id, termsVersion: 'v1' })
    await confirmReservationGroup(repo, { tenantId, reservationGroupId: returnGroup.id })

    const startingOn10th = await repo.listReservationsStartingOn(tenantId, '2026-03-10')
    expect(startingOn10th.map((r) => r.id)).toEqual([pickupReservations[0]!.id])
    expect(startingOn10th[0]!.state).toBe('confirmed')

    const endingOn10th = await repo.listReservationsEndingOn(tenantId, '2026-03-10')
    expect(endingOn10th.map((r) => r.id)).toEqual([returnReservations[0]!.id])

    // Neither boundary matches an unrelated day.
    expect(await repo.listReservationsStartingOn(tenantId, '2026-03-09')).toEqual([])
    expect(await repo.listReservationsEndingOn(tenantId, '2026-03-11')).toEqual([])
  })

  it('FR-28: listReservationsEndedBefore/StartedOnOrBefore find only Confirmed Reservations on the correct side of the boundary', async () => {
    await seedRentableAssets(hammerTypeId, 3)
    const repo = createPostgresAvailabilityReservationRepository(sql)

    // Ended well before today — an Overdue candidate.
    const { group: pastGroup, reservations: pastReservations } = await checkoutReservationGroup(repo, {
      tenantId,
      lines: [{ assetTypeId: hammerTypeId, period: { startDay: '2026-02-01', endDay: '2026-02-03' } }],
    })
    await recordTermsAcceptance(repo, { tenantId, reservationGroupId: pastGroup.id, termsVersion: 'v1' })
    await confirmReservationGroup(repo, { tenantId, reservationGroupId: pastGroup.id })

    // Ends in the future — must NOT appear as an Overdue candidate.
    await checkoutReservationGroup(repo, {
      tenantId,
      lines: [{ assetTypeId: hammerTypeId, period: { startDay: '2026-04-01', endDay: '2026-04-03' } }],
    })

    const endedBefore = await repo.listReservationsEndedBefore(tenantId, '2026-03-10')
    expect(endedBefore.map((r) => r.id)).toEqual([pastReservations[0]!.id])

    // Started on-or-before today — a NoShow candidate.
    const { group: startedGroup, reservations: startedReservations } = await checkoutReservationGroup(repo, {
      tenantId,
      lines: [{ assetTypeId: hammerTypeId, period: { startDay: '2026-03-10', endDay: '2026-03-12' } }],
    })
    await recordTermsAcceptance(repo, { tenantId, reservationGroupId: startedGroup.id, termsVersion: 'v1' })
    await confirmReservationGroup(repo, { tenantId, reservationGroupId: startedGroup.id })

    const startedOnOrBefore = await repo.listReservationsStartedOnOrBefore(tenantId, '2026-03-10')
    const startedIds = startedOnOrBefore.map((r) => r.id)
    expect(startedIds).toContain(pastReservations[0]!.id) // started 2026-02-01, well before too
    expect(startedIds).toContain(startedReservations[0]!.id)
    expect(startedIds).toHaveLength(2) // the future-starting one (2026-04-01) must not appear
  })

  it('#238: records the day rate given at checkout, with its currency, and reads it back', async () => {
    await seedRentableAssets(hammerTypeId, 1)
    await seedRentableAssets(scaffoldTypeId, 1)
    const repo = createPostgresAvailabilityReservationRepository(sql)

    const { group, reservations } = await checkoutReservationGroup(repo, {
      tenantId,
      lines: [
        {
          assetTypeId: hammerTypeId,
          period: { startDay: '2026-05-01', endDay: '2026-05-02' },
          dayRate: createMonetaryAmount(1500),
        },
        // A line with no rate given stays null — never invented.
        { assetTypeId: scaffoldTypeId, period: { startDay: '2026-05-01', endDay: '2026-05-02' } },
      ],
    })
    expect(reservations.map((r) => r.dayRate)).toEqual([createMonetaryAmount(1500), null])

    const stored = await repo.listReservationsForGroup(tenantId, group.id)
    expect(stored.map((r) => r.dayRate)).toEqual([createMonetaryAmount(1500), null])

    // D-21 at the database level: never an amount without its currency.
    await expect(
      sql`update reservations set day_rate_currency = null where id = ${reservations[0]!.id}`,
    ).rejects.toThrow()

    // S-25's source reads the recorded rate, Tenant-scoped (FR-33).
    await recordTermsAcceptance(repo, { tenantId, reservationGroupId: group.id, termsVersion: 'v1' })
    await confirmReservationGroup(repo, { tenantId, reservationGroupId: group.id })
    const source = createPostgresReportingSource(sql)
    const reported = await source.listConfirmedReservationsOfGroups(tenantId, [group.id])
    expect(reported.map((r) => r.dayRate)).toEqual([createMonetaryAmount(1500), null])
    const otherTenant = '00000000-0000-0000-0000-000000000000' as TenantId
    expect(await source.listConfirmedReservationsOfGroups(otherTenant, [group.id])).toEqual([])
  })
})
