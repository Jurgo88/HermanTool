// Integration tests for the Delivery fee correction migration
// (supabase/migrations/20261121090000_delivery_fee_correction.sql, #237)
// against a real Postgres: the supersede columns and constraints, the
// one-original index under concurrency, the km re-price transaction, and
// the S-29 schedule's "attestation in force".
//
// Self-skips when NUXT_DATABASE_URL is not set, matching every other
// integration suite in this repo.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type postgres from 'postgres'
import { createDatabaseClient } from '../../../../server/utils/db'
import { createMonetaryAmount, type TenantId } from '../../../../server/contexts/_shared'
import {
  attestDeliveryFeePayment,
  confirmDeliveryByPhone,
  priceOutsideZoneDelivery,
  quoteDeliveryRequests,
  recordDeliveries,
} from '../../../../server/contexts/logistics-delivery/delivery'
import { createPostgresLogisticsDeliveryRepository } from '../../../../server/contexts/logistics-delivery/repository'
import {
  DeliveryFeeAlreadyAttestedError,
  DeliveryFeeCorrectionError,
  DeliveryNotFoundError,
} from '../../../../server/contexts/logistics-delivery/types'
import { listScheduledLegs } from '../../../../server/utils/delivery-schedule'
import { getTenantSettings, setDeliverySettings } from '../../../../server/utils/tenant-settings'

const databaseUrl = process.env.NUXT_DATABASE_URL ?? ''

const settings = {
  flatFee: createMonetaryAmount(1500),
  perKmRate: createMonetaryAmount(80),
  originAddress: 'Májová 103, 956 21 Jacovce',
  maxDistanceKm: null,
}

describe.skipIf(!databaseUrl)('Delivery fee correction (integration, #237)', () => {
  let sql: postgres.Sql
  let tenantId: TenantId
  let operatorId: string
  let deliveryId: number

  beforeEach(async () => {
    sql = createDatabaseClient(databaseUrl)
    await sql`truncate table delivery_fee_payments, deliveries restart identity cascade`
    await sql`truncate table reservations, reservation_groups, asset_type_day_holds, asset_type_slot_holds restart identity cascade`

    const [tenant] = await sql<{ id: string }[]>`select id from tenants order by created_at limit 1`
    tenantId = tenant!.id as TenantId
    const [operator] = await sql<
      { id: string }[]
    >`select id from operators order by created_at limit 1`
    operatorId = operator!.id

    const [assetType] = await sql<{ id: number }[]>`
      insert into asset_types (tenant_id) values (${tenantId}) returning id
    `
    const [group] = await sql<{ id: number }[]>`
      insert into reservation_groups (tenant_id) values (${tenantId}) returning id
    `
    await sql`
      insert into reservations (tenant_id, reservation_group_id, asset_type_id, start_day, end_day, state, pending_expires_at)
      values (${tenantId}, ${group!.id}, ${assetType!.id}, '2026-12-01', '2026-12-03', 'confirmed', now())
    `
    const [delivery] = await sql<{ id: number }[]>`
      insert into deliveries (tenant_id, reservation_group_id, leg, time_window, outside_zone, address)
      values (${tenantId}, ${group!.id}, 'delivery', 'morning', true, 'Senec, Nová 5')
      returning id
    `
    deliveryId = delivery!.id

    await priceOutsideZoneDelivery(createPostgresLogisticsDeliveryRepository(sql), {
      tenantId,
      deliveryId,
      distanceKm: 20,
      settings,
      operatorId,
    })
  })

  afterEach(async () => {
    await sql?.end()
  })

  it('stores a correction that names the row it supersedes, and refuses an unreasoned one', async () => {
    const repo = createPostgresLogisticsDeliveryRepository(sql)
    const original = await attestDeliveryFeePayment(repo, {
      tenantId,
      deliveryId,
      method: 'cash',
      operatorId,
    })
    const corrected = await attestDeliveryFeePayment(repo, {
      tenantId,
      deliveryId,
      method: 'qr',
      operatorId,
      correction: { supersedesId: original.id, reason: 'QR' },
    })
    expect(corrected).toMatchObject({
      supersedesId: original.id,
      correctionReason: 'QR',
      method: 'qr',
    })

    // The schema itself, not only the domain, ties a supersede to a reason.
    await expect(sql`
      insert into delivery_fee_payments (tenant_id, delivery_id, amount_cents, method, operator_id, supersedes_id)
      values (${tenantId}, ${deliveryId}, 3100, 'cash', ${operatorId}, ${corrected.id})
    `).rejects.toThrow()
  })

  it('lets only one of two concurrent first attestations land', async () => {
    const attempt = () =>
      attestDeliveryFeePayment(createPostgresLogisticsDeliveryRepository(sql), {
        tenantId,
        deliveryId,
        method: 'cash',
        operatorId,
      })
    const results = await Promise.allSettled([attempt(), attempt()])
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1)
    const rejected = results.find((r) => r.status === 'rejected') as PromiseRejectedResult
    expect(rejected.reason).toBeInstanceOf(DeliveryFeeAlreadyAttestedError)
    const [{ count }] = await sql<{ count: number }[]>`
      select count(*)::int as count from delivery_fee_payments where delivery_id = ${deliveryId}
    `
    expect(count).toBe(1)
  })

  it('lets only one of two concurrent corrections of the same row land', async () => {
    const original = await attestDeliveryFeePayment(
      createPostgresLogisticsDeliveryRepository(sql),
      {
        tenantId,
        deliveryId,
        method: 'cash',
        operatorId,
      },
    )
    const correct = (method: 'qr' | 'card_terminal') =>
      attestDeliveryFeePayment(createPostgresLogisticsDeliveryRepository(sql), {
        tenantId,
        deliveryId,
        method,
        operatorId,
        correction: { supersedesId: original.id, reason: method },
      })
    const results = await Promise.allSettled([correct('qr'), correct('card_terminal')])
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1)
    const rejected = results.find((r) => r.status === 'rejected') as PromiseRejectedResult
    expect(rejected.reason).toBeInstanceOf(DeliveryFeeCorrectionError)
  })

  it('re-prices a corrected km and attests the new price in one transaction', async () => {
    const repo = createPostgresLogisticsDeliveryRepository(sql)
    const original = await attestDeliveryFeePayment(repo, {
      tenantId,
      deliveryId,
      method: 'cash',
      operatorId,
    })
    const corrected = await attestDeliveryFeePayment(repo, {
      tenantId,
      deliveryId,
      method: 'cash',
      operatorId,
      correction: { supersedesId: original.id, reason: 'Zlé km', distanceKm: 10 },
      settings,
    })
    expect(corrected.amount).toEqual(createMonetaryAmount(2300))
    expect(await repo.getDelivery(tenantId, deliveryId)).toMatchObject({
      distanceKm: 10,
      fee: createMonetaryAmount(2300),
    })
  })

  it('rolls the re-price back when the attestation fails', async () => {
    const repo = createPostgresLogisticsDeliveryRepository(sql)
    const original = await attestDeliveryFeePayment(repo, {
      tenantId,
      deliveryId,
      method: 'cash',
      operatorId,
    })
    await attestDeliveryFeePayment(repo, {
      tenantId,
      deliveryId,
      method: 'qr',
      operatorId,
      correction: { supersedesId: original.id, reason: 'QR' },
    })
    // A stale correction of the original: refused, and the km stays 20.
    await expect(
      attestDeliveryFeePayment(repo, {
        tenantId,
        deliveryId,
        method: 'cash',
        operatorId,
        correction: { supersedesId: original.id, reason: 'km', distanceKm: 3 },
        settings,
      }),
    ).rejects.toThrow(DeliveryFeeCorrectionError)
    expect(await repo.getDelivery(tenantId, deliveryId)).toMatchObject({ distanceKm: 20 })
  })

  it('shows the attestation in force on the S-29 schedule', async () => {
    const repo = createPostgresLogisticsDeliveryRepository(sql)
    const before = await listScheduledLegs(sql, {
      tenantId,
      fromDay: '2026-11-25',
      toDay: '2026-12-10',
    })
    expect(before).toHaveLength(1)
    expect(before[0]).toMatchObject({ feeAttested: false, feePayment: null, confirmed: true })

    const original = await attestDeliveryFeePayment(repo, {
      tenantId,
      deliveryId,
      method: 'cash',
      operatorId,
    })
    const corrected = await attestDeliveryFeePayment(repo, {
      tenantId,
      deliveryId,
      method: 'qr',
      operatorId,
      correction: { supersedesId: original.id, reason: 'QR' },
    })

    const [leg] = await listScheduledLegs(sql, {
      tenantId,
      fromDay: '2026-11-25',
      toDay: '2026-12-10',
    })
    expect(leg).toMatchObject({
      feeAttested: true,
      feePayment: {
        id: corrected.id,
        method: 'qr',
        amount: createMonetaryAmount(3100),
        corrected: true,
      },
    })
  })

  // D-80 (#321): migration 20261211120000 — the Operator's phone call.
  it('shows the phone confirmation in force and the agreed time, keeping the request (D-80)', async () => {
    const repo = createPostgresLogisticsDeliveryRepository(sql)
    const range = { tenantId, fromDay: '2026-11-25', toDay: '2026-12-10' }
    const [before] = await listScheduledLegs(sql, range)
    expect(before).toMatchObject({ phoneConfirmation: null })

    await confirmDeliveryByPhone(repo, { tenantId, deliveryId, operatorId, agreedTime: null })
    await confirmDeliveryByPhone(repo, { tenantId, deliveryId, operatorId, agreedTime: '10:30' })

    const [leg] = await listScheduledLegs(sql, range)
    expect(leg!.phoneConfirmation).toMatchObject({ agreedTime: '10:30' })
    expect(leg!.effectiveTime).toBe('10:30')
    expect(leg!.requestedTime).toBe(before!.requestedTime)
    expect(await repo.listPhoneConfirmations(tenantId, deliveryId)).toHaveLength(2)
  })

  it("refuses to confirm another Tenant's leg (FR-33)", async () => {
    const repo = createPostgresLogisticsDeliveryRepository(sql)
    const otherTenant = '99999999-9999-9999-9999-999999999999' as TenantId
    await expect(
      confirmDeliveryByPhone(repo, {
        tenantId: otherTenant,
        deliveryId,
        operatorId,
        agreedTime: null,
      }),
    ).rejects.toThrow(DeliveryNotFoundError)
    expect(await repo.listPhoneConfirmations(tenantId, deliveryId)).toHaveLength(0)
  })
})

// D-74 (#268): migration 20261204120000 — map-priced legs and the settings.
describe.skipIf(!databaseUrl)('Delivery priced from the map (integration, D-74)', () => {
  let sql: postgres.Sql
  let tenantId: TenantId
  let operatorId: string
  let groupId: number

  beforeEach(async () => {
    sql = createDatabaseClient(databaseUrl)
    await sql`truncate table delivery_fee_payments, deliveries restart identity cascade`
    await sql`truncate table reservations, reservation_groups, asset_type_day_holds, asset_type_slot_holds restart identity cascade`
    const [tenant] = await sql<{ id: string }[]>`select id from tenants order by created_at limit 1`
    tenantId = tenant!.id as TenantId
    const [operator] = await sql<{ id: string }[]>`select id from operators order by created_at limit 1`
    operatorId = operator!.id
    const [group] = await sql<{ id: number }[]>`
      insert into reservation_groups (tenant_id) values (${tenantId}) returning id
    `
    groupId = group!.id
  })

  afterEach(async () => {
    await sql?.end()
  })

  it('records a map-priced service with its km and no municipality; a leg with neither is refused', async () => {
    const repo = createPostgresLogisticsDeliveryRepository(sql)
    const { quoted } = await quoteDeliveryRequests({
      settings: { ...settings, flatFee: null, perKmRate: createMonetaryAmount(150) },
      requests: (['delivery', 'collection'] as const).map((leg) => ({
        leg,
        requestedTime: '09:30',
        outsideZone: false,
        municipalityId: null,
        address: 'Hlavná 1, Topoľčany',
      })),
      gateway: { roadDistance: async () => ({ distanceKm: 12, destinationLabel: 'Hlavná 1, Topoľčany' }) },
    })
    const recorded = await recordDeliveries(repo, { tenantId, reservationGroupId: groupId, quoted })

    const rows = await sql<
      {
        leg: string
        distance_km: number
        fee_cents: number
        municipality_id: number | null
        requested_time: string
        time_window: string
      }[]
    >`
      select leg, distance_km, fee_cents, municipality_id, requested_time, time_window from deliveries
      where reservation_group_id = ${groupId} order by leg desc
    `
    // D-75: the requested time is stored, the half-day derived beside it.
    expect(rows).toEqual([
      {
        leg: 'delivery',
        distance_km: 12,
        fee_cents: 1800,
        municipality_id: null,
        requested_time: '09:30',
        time_window: 'morning',
      },
      {
        leg: 'collection',
        distance_km: 12,
        fee_cents: 0,
        municipality_id: null,
        requested_time: '09:30',
        time_window: 'morning',
      },
    ])
    expect(recorded).toHaveLength(2)

    await sql`delete from deliveries where reservation_group_id = ${groupId}`
    await expect(sql`
      insert into deliveries (tenant_id, reservation_group_id, leg, time_window, outside_zone, address)
      values (${tenantId}, ${groupId}, 'delivery', 'morning', false, 'Hlavná 1')
    `).rejects.toThrow(/deliveries_zone_has_municipality/)
  })

  it('stores the origin address and the maximum distance, scoped to the Tenant (FR-33)', async () => {
    const saved = await setDeliverySettings(sql, {
      tenantId,
      flatFeeCents: null,
      perKmCents: 150,
      originAddress: '  Májová 103, 956 21 Jacovce ',
      maxDistanceKm: 40,
      operatorId,
    })
    expect(saved).toMatchObject({
      deliveryOriginAddress: 'Májová 103, 956 21 Jacovce',
      deliveryMaxDistanceKm: 40,
      deliveryPerKmRate: createMonetaryAmount(150),
      deliveryFlatFee: null,
    })
    await expect(
      setDeliverySettings(sql, {
        tenantId,
        flatFeeCents: null,
        perKmCents: 150,
        originAddress: 'Májová 103',
        maxDistanceKm: 0,
        operatorId,
      }),
    ).rejects.toThrow()
    const other = await getTenantSettings(sql, '22222222-2222-2222-2222-222222222222' as TenantId)
    expect(other.deliveryOriginAddress).toBeNull()
  })
})

// #276: migration 20261205090000 — the origin's coordinates.
describe.skipIf(!databaseUrl)('Delivery origin position (integration, #276)', () => {
  let sql: postgres.Sql
  let tenantId: TenantId
  let operatorId: string

  beforeEach(async () => {
    sql = createDatabaseClient(databaseUrl)
    const [tenant] = await sql<{ id: string }[]>`select id from tenants order by created_at limit 1`
    tenantId = tenant!.id as TenantId
    const [operator] = await sql<{ id: string }[]>`select id from operators order by created_at limit 1`
    operatorId = operator!.id
  })

  afterEach(async () => {
    await sql?.end()
  })

  it('keeps the coordinates while the origin address stays, and clears them when it changes', async () => {
    const save = (originAddress: string) =>
      setDeliverySettings(sql, {
        tenantId,
        flatFeeCents: null,
        perKmCents: 150,
        originAddress,
        maxDistanceKm: null,
        operatorId,
      })
    await save('Májová 103, 956 21 Jacovce')
    await sql`
      update tenant_settings set delivery_origin_lon = 18.1370946, delivery_origin_lat = 48.5899154
      where tenant_id = ${tenantId}
    `

    const same = await save('Májová 103, 956 21 Jacovce')
    expect(same.deliveryOriginPosition).toEqual({ lon: 18.1370946, lat: 48.5899154 })

    const moved = await save('Hlavná 1, 955 01 Topoľčany')
    expect(moved.deliveryOriginPosition).toBeNull()

    await expect(
      sql`update tenant_settings set delivery_origin_lon = 18 where tenant_id = ${tenantId}`,
    ).rejects.toThrow(/tenant_settings_delivery_origin_position/)
  })
})
