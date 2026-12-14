// D-84 (supersedes D-09; #343) against a real Postgres: the release point is
// written once, the freed slots are decremented exactly once even when two
// requests race (D-33), and the display read sees it (FR-03).
//
// Self-skips when NUXT_DATABASE_URL is not set, matching every other
// integration suite in this repo.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type postgres from 'postgres'
import { createDatabaseClient } from '../../../../server/utils/db'
import type { TenantId } from '../../../../server/contexts/_shared'
import { createPostgresAvailabilityReservationRepository } from '../../../../server/contexts/availability-reservation/repository'
import {
  cancelReservation,
  checkoutReservationGroup,
  confirmReservationGroup,
  getAvailableCountsForPeriod,
  recordTermsAcceptance,
  releaseRemainingHolds,
} from '../../../../server/contexts/availability-reservation/reservation'

const databaseUrl = process.env.NUXT_DATABASE_URL ?? ''
// 6 March 2026 13:10 in Bratislava (UTC+1): released from the 13:30 slot.
const midAfternoon = new Date('2026-03-06T12:10:00.000Z')

describe.skipIf(!databaseUrl)('Released holds after an early return (integration, D-84)', () => {
  let sql: postgres.Sql
  let tenantId: TenantId
  let operatorId: string
  let hammerTypeId: number

  async function heldSlots(day: string): Promise<number[]> {
    const rows = await sql<{ slot: number }[]>`
      select slot from asset_type_slot_holds
      where tenant_id = ${tenantId} and asset_type_id = ${hammerTypeId}
        and rental_day = ${day} and held_count > 0
      order by slot
    `
    return rows.map((r) => r.slot)
  }

  async function confirmedReservation(startDay: string, endDay: string): Promise<number> {
    const repo = createPostgresAvailabilityReservationRepository(sql)
    const { group, reservations } = await checkoutReservationGroup(repo, {
      tenantId,
      lines: [{ assetTypeId: hammerTypeId, period: { startDay, endDay } }],
    })
    await recordTermsAcceptance(repo, {
      tenantId,
      reservationGroupId: group.id,
      termsVersion: 'v1',
    })
    await confirmReservationGroup(repo, { tenantId, reservationGroupId: group.id })
    return reservations[0]!.id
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
    await sql`
      insert into assets (tenant_id, asset_type_id, status, registered_by_operator_id, status_changed_by_operator_id)
      values (${tenantId}, ${hammerTypeId}, 'rentable', ${operatorId}, ${operatorId})
    `
  })

  afterEach(async () => {
    await sql?.end()
  })

  it('records the release point once and decrements the freed slots once, however many requests race (D-33)', async () => {
    const reservationId = await confirmedReservation('2026-03-05', '2026-03-07')

    const results = await Promise.all(
      Array.from({ length: 4 }, () =>
        releaseRemainingHolds(createPostgresAvailabilityReservationRepository(sql), {
          tenantId,
          reservationId,
          now: midAfternoon,
        }),
      ),
    )
    expect(results.filter((r) => r !== null)).toEqual([{ day: '2026-03-06', minute: 810 }])

    expect(await heldSlots('2026-03-05')).toHaveLength(48)
    expect(await heldSlots('2026-03-06')).toEqual(Array.from({ length: 27 }, (_, i) => i))
    expect(await heldSlots('2026-03-07')).toEqual([])

    const [row] = await sql<{ day: string; minute: number; start_day: string; end_day: string }[]>`
      select holds_released_day::text as day, holds_released_minute as minute,
        start_day::text as start_day, end_day::text as end_day
      from reservations where id = ${reservationId}
    `
    // The paid period is untouched — nothing is refunded (D-84).
    expect(row).toEqual({
      day: '2026-03-06',
      minute: 810,
      start_day: '2026-03-05',
      end_day: '2026-03-07',
    })
  })

  it('offers the released days again and keeps the held part held (D-08, FR-03)', async () => {
    const reservationId = await confirmedReservation('2026-03-05', '2026-03-07')
    const repo = createPostgresAvailabilityReservationRepository(sql)
    await releaseRemainingHolds(repo, { tenantId, reservationId, now: midAfternoon })

    const counts = await getAvailableCountsForPeriod(repo, repo.readRentablePoolCount, {
      tenantId,
      assetTypeId: hammerTypeId,
      period: { startDay: '2026-03-05', endDay: '2026-03-07' },
    })
    expect(counts.map((c) => c.available)).toEqual([0, 0, 1])

    const afternoon = await getAvailableCountsForPeriod(repo, repo.readRentablePoolCount, {
      tenantId,
      assetTypeId: hammerTypeId,
      period: { startDay: '2026-03-06', endDay: '2026-03-06', startMinute: 840, endMinute: 960 },
    })
    expect(afternoon).toEqual([{ day: '2026-03-06', available: 1 }])

    // Another Customer takes the 7th; cancelling the first Reservation
    // afterwards must not give back that Customer's hold.
    await confirmedReservation('2026-03-07', '2026-03-07')
    await cancelReservation(repo, { tenantId, reservationId })
    expect(await heldSlots('2026-03-05')).toEqual([])
    expect(await heldSlots('2026-03-06')).toEqual([])
    expect(await heldSlots('2026-03-07')).toHaveLength(48)
  })

  it('refuses a release point outside the period or off the 30-minute steps', async () => {
    const reservationId = await confirmedReservation('2026-03-05', '2026-03-07')
    await expect(
      sql`update reservations set holds_released_day = '2026-03-09', holds_released_minute = 0 where id = ${reservationId}`,
    ).rejects.toThrow()
    await expect(
      sql`update reservations set holds_released_day = '2026-03-06', holds_released_minute = 815 where id = ${reservationId}`,
    ).rejects.toThrow()
    await expect(
      sql`update reservations set holds_released_day = '2026-03-06' where id = ${reservationId}`,
    ).rejects.toThrow()
  })
})
