// Logistics & Delivery (D-66, D-74; #217, #268). Delivery and Collection
// are one service, priced from the road distance; a call-me service is
// priced once by the Operator after the phone call.
import { beforeEach, describe, expect, it } from 'vitest'
import { createMonetaryAmount, type TenantId } from '../../../../server/contexts/_shared'
import {
  DELIVERY_TIMES,
  assertDeliveryTimesChosen,
  attestDeliveryFeePayment,
  confirmDeliveryByPhone,
  currentDeliveryFeePayment,
  currentPhoneConfirmation,
  effectiveDeliveryTime,
  inZoneFeeTotal,
  isDeliveryOffered,
  priceDeliveryService,
  priceOutsideZoneDelivery,
  quoteDeliveryRequests,
  recordDeliveries,
  timeWindowOf,
} from '../../../../server/contexts/logistics-delivery/delivery'
import type { LogisticsDeliveryRepository } from '../../../../server/contexts/logistics-delivery/repository'
import {
  DeliveryAddressNotFoundError,
  DeliveryAddressRequiredError,
  DeliveryBeyondMaxDistanceError,
  DeliveryDistanceUnavailableError,
  DeliveryFeeAlreadyAttestedError,
  DeliveryFeeCorrectionError,
  DeliveryNotFoundError,
  DeliveryNotOfferedError,
  DeliveryServiceIncompleteError,
  DeliveryTimeNotOfferedError,
  DeliveryTimeRequiredError,
  DuplicateDeliveryLegError,
  OutsideZonePricingError,
  type Delivery,
  type DeliveryDistanceGateway,
  type DeliveryFeePayment,
  type DeliveryPhoneConfirmation,
  type DeliveryRequest,
  type DeliverySettings,
  type DeliveryZoneMunicipality,
} from '../../../../server/contexts/logistics-delivery/types'

const tenantA = '11111111-1111-1111-1111-111111111111' as TenantId
const tenantB = '22222222-2222-2222-2222-222222222222' as TenantId
const operatorId = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'

// The owner's values of 4 December 2026: 1,50 €/km from the shop, no flat fee.
const settings: DeliverySettings = {
  flatFee: null,
  perKmRate: createMonetaryAmount(150),
  originAddress: 'Májová 103, 956 21 Jacovce',
  maxDistanceKm: null,
}

// A stand-in for Mapy.com: a fixed road distance per destination.
function fakeGateway(distances: Record<string, number | 'down'>): DeliveryDistanceGateway & {
  calls: { origin: string; destination: string }[]
} {
  const calls: { origin: string; destination: string }[] = []
  return {
    calls,
    async roadDistance(origin, destination) {
      calls.push({ origin, destination })
      const km = distances[destination]
      if (km === 'down') throw new Error('Mapy.com timed out')
      return km === undefined ? null : { distanceKm: km, destinationLabel: `${destination}, Slovensko` }
    },
  }
}

const gateway = fakeGateway({ 'Hlavná 1, Topoľčany': 12, 'Nová 5, Bratislava': 140, Výpadok: 'down' })

function fakeRepo(): LogisticsDeliveryRepository {
  const zone: DeliveryZoneMunicipality[] = []
  const deliveries: Delivery[] = []
  const payments: DeliveryFeePayment[] = []
  const phoneConfirmations: DeliveryPhoneConfirmation[] = []
  const self: LogisticsDeliveryRepository = {
    async transaction(fn) {
      return fn(self)
    },
    async listZone(tenantId) {
      return zone.filter((m) => m.tenantId === tenantId)
    },
    async getZoneMunicipality(tenantId, id) {
      return zone.find((m) => m.tenantId === tenantId && m.id === id) ?? null
    },
    async insertZoneMunicipality(tenantId, { name }) {
      const m = { id: zone.length + 1, tenantId, name }
      zone.push(m)
      return m
    },
    async markZoneMunicipalityRemoved(tenantId, id) {
      const i = zone.findIndex((m) => m.tenantId === tenantId && m.id === id)
      if (i >= 0) zone.splice(i, 1)
    },
    async insertDelivery(tenantId, p) {
      const d: Delivery = {
        id: deliveries.length + 1,
        tenantId,
        ...p,
        distanceKm: p.distanceKm ?? null,
        pricedByOperatorId: null,
        pricedAt: null,
      }
      deliveries.push(d)
      return { ...d }
    },
    async getDelivery(tenantId, id) {
      const d = deliveries.find((x) => x.tenantId === tenantId && x.id === id)
      return d ? { ...d } : null
    },
    async listDeliveriesForGroup(tenantId, groupId) {
      return deliveries.filter((d) => d.tenantId === tenantId && d.reservationGroupId === groupId)
    },
    async eraseAddressesForGroup(tenantId, groupId) {
      const legs = deliveries.filter(
        (d) => d.tenantId === tenantId && d.reservationGroupId === groupId && d.address !== '',
      )
      for (const d of legs) d.address = ''
      return legs.length
    },
    async setOutsideZonePrice(tenantId, id, { distanceKm, fee, operatorId: by }) {
      const d = deliveries.find((x) => x.tenantId === tenantId && x.id === id)!
      Object.assign(d, { distanceKm, fee, pricedByOperatorId: by, pricedAt: new Date() })
      return { ...d }
    },
    async insertFeePayment(tenantId, p) {
      const row = { id: payments.length + 1, tenantId, attestedAt: new Date(), ...p }
      payments.push(row)
      return row
    },
    async listFeePayments(tenantId, deliveryId) {
      return payments.filter((p) => p.tenantId === tenantId && p.deliveryId === deliveryId)
    },
    async insertPhoneConfirmation(tenantId, p) {
      const row = { id: phoneConfirmations.length + 1, tenantId, confirmedAt: new Date(), ...p }
      phoneConfirmations.push(row)
      return row
    },
    async listPhoneConfirmations(tenantId, deliveryId) {
      return phoneConfirmations.filter(
        (c) => c.tenantId === tenantId && c.deliveryId === deliveryId,
      )
    },
  }
  return self
}

let repo: LogisticsDeliveryRepository

// D-74: the service is both legs, to one address.
const service = (patch: Partial<DeliveryRequest> = {}): DeliveryRequest[] =>
  (['delivery', 'collection'] as const).map((leg) => ({
    leg,
    requestedTime: leg === 'delivery' ? '09:30' : '14:00',
    outsideZone: false,
    municipalityId: null,
    address: 'Hlavná 1, Topoľčany',
    ...patch,
  }))

beforeEach(() => {
  repo = fakeRepo()
})

describe('isDeliveryOffered and priceDeliveryService (D-74, D-21)', () => {
  it('is offered once the per-km rate and the origin are set; the flat fee is optional', () => {
    expect(isDeliveryOffered(settings)).toBe(true)
    expect(isDeliveryOffered({ ...settings, perKmRate: null })).toBe(false)
    expect(isDeliveryOffered({ ...settings, originAddress: '  ' })).toBe(false)
  })

  it('is km × rate, plus the flat fee when set', () => {
    expect(priceDeliveryService(settings, 12)).toEqual(createMonetaryAmount(1800))
    expect(priceDeliveryService({ ...settings, flatFee: createMonetaryAmount(500) }, 12)).toEqual(
      createMonetaryAmount(2300),
    )
    expect(() => priceDeliveryService({ ...settings, perKmRate: null }, 12)).toThrow(DeliveryNotOfferedError)
    expect(() => priceDeliveryService(settings, 2.5)).toThrow(OutsideZonePricingError)
    expect(() => priceDeliveryService(settings, 1001)).toThrow(OutsideZonePricingError)
  })
})

describe('quoteDeliveryRequests (D-74)', () => {
  it('prices the service from the road distance: the whole price on Delivery, Collection included', async () => {
    const quote = await quoteDeliveryRequests({ settings, requests: service(), gateway })

    expect(quote.fee).toEqual(createMonetaryAmount(1800))
    expect(quote.distanceKm).toBe(12)
    expect(quote.destinationLabel).toBe('Hlavná 1, Topoľčany, Slovensko')
    expect(quote.quoted.map((q) => [q.request.leg, q.fee, q.distanceKm])).toEqual([
      ['delivery', createMonetaryAmount(1800), 12],
      ['collection', createMonetaryAmount(0), 12],
    ])
    expect(gateway.calls.at(-1)).toEqual({ origin: 'Májová 103, 956 21 Jacovce', destination: 'Hlavná 1, Topoľčany' })
  })

  it('refuses an address beyond the maximum distance, with the km', async () => {
    const err = await quoteDeliveryRequests({
      settings: { ...settings, maxDistanceKm: 50 },
      requests: service({ address: 'Nová 5, Bratislava' }),
      gateway,
    }).catch((e: unknown) => e)
    expect(err).toBeInstanceOf(DeliveryBeyondMaxDistanceError)
    expect(err).toMatchObject({ distanceKm: 140, maxDistanceKm: 50 })
    // Exactly at the limit is still delivered.
    await expect(
      quoteDeliveryRequests({ settings: { ...settings, maxDistanceKm: 12 }, requests: service(), gateway }),
    ).resolves.toMatchObject({ distanceKm: 12 })
  })

  it('says the address was not found, or that the map is unavailable, without inventing a price', async () => {
    await expect(
      quoteDeliveryRequests({ settings, requests: service({ address: 'Neexistujúca 99' }), gateway }),
    ).rejects.toThrow(DeliveryAddressNotFoundError)
    await expect(
      quoteDeliveryRequests({ settings, requests: service({ address: 'Výpadok' }), gateway }),
    ).rejects.toThrow(DeliveryDistanceUnavailableError)
    await expect(quoteDeliveryRequests({ settings, requests: service(), gateway: null })).rejects.toThrow(
      DeliveryDistanceUnavailableError,
    )
  })

  it('accepts a call-me service unpriced, and never asks the map for it', async () => {
    const quiet = fakeGateway({})
    const quote = await quoteDeliveryRequests({
      settings,
      requests: service({ outsideZone: true, address: 'Senec, Nová 5' }),
      gateway: quiet,
    })
    expect(quote.fee).toBeNull()
    expect(quote.quoted.map((q) => q.fee)).toEqual([null, null])
    expect(quiet.calls).toEqual([])
    // Without a maps key, a call is the only way, and it still works.
    await expect(
      quoteDeliveryRequests({ settings, requests: service({ outsideZone: true }), gateway: null }),
    ).resolves.toMatchObject({ fee: null })
  })

  it('is one service: both legs, one address, one choice of call-me', async () => {
    await expect(
      quoteDeliveryRequests({ settings, requests: service().slice(0, 1), gateway }),
    ).rejects.toThrow(DeliveryServiceIncompleteError)
    const [delivery, collection] = service()
    await expect(
      quoteDeliveryRequests({ settings, requests: [delivery!, { ...collection!, address: 'Iná 2' }], gateway }),
    ).rejects.toThrow(DeliveryServiceIncompleteError)
    await expect(
      quoteDeliveryRequests({ settings, requests: [delivery!, { ...collection!, outsideZone: true }], gateway }),
    ).rejects.toThrow(DeliveryServiceIncompleteError)
    await expect(
      quoteDeliveryRequests({ settings, requests: [delivery!, delivery!], gateway }),
    ).rejects.toThrow(DuplicateDeliveryLegError)
    await expect(
      quoteDeliveryRequests({ settings, requests: service({ address: '  ' }), gateway }),
    ).rejects.toThrow(DeliveryAddressRequiredError)
  })

  it('is not offered without the rate or the origin; a pickup needs nothing', async () => {
    await expect(
      quoteDeliveryRequests({ settings: { ...settings, perKmRate: null }, requests: service(), gateway }),
    ).rejects.toThrow(DeliveryNotOfferedError)
    expect(
      await quoteDeliveryRequests({ settings: { ...settings, perKmRate: null }, requests: [], gateway }),
    ).toMatchObject({ quoted: [], fee: null })
  })
})

describe('requested time (D-75, #282)', () => {
  it('offers 08:00 to 17:00 in 30-minute steps', () => {
    expect(DELIVERY_TIMES[0]).toBe('08:00')
    expect(DELIVERY_TIMES.at(-1)).toBe('17:00')
    expect(DELIVERY_TIMES).toHaveLength(19)
    expect(DELIVERY_TIMES).toContain('12:30')
  })

  it('derives the half-day from the time: before 12:00 is morning', () => {
    expect(timeWindowOf('08:00')).toBe('morning')
    expect(timeWindowOf('11:30')).toBe('morning')
    expect(timeWindowOf('12:00')).toBe('afternoon')
    expect(timeWindowOf('17:00')).toBe('afternoon')
  })

  it('refuses a time that is not offered', async () => {
    for (const time of ['07:30', '17:30', '09:15', '9:30']) {
      await expect(
        quoteDeliveryRequests({ settings, requests: service({ requestedTime: time }), gateway }),
      ).rejects.toThrow(DeliveryTimeNotOfferedError)
    }
  })

  it('prices a service whose times are still being chosen; a checkout refuses it', async () => {
    const choosing = service({ requestedTime: null })
    await expect(quoteDeliveryRequests({ settings, requests: choosing, gateway })).resolves.toMatchObject({
      distanceKm: 12,
    })
    expect(() => assertDeliveryTimesChosen(choosing)).toThrow(DeliveryTimeRequiredError)
    expect(() => assertDeliveryTimesChosen(service())).not.toThrow()
    const { quoted } = await quoteDeliveryRequests({ settings, requests: choosing, gateway })
    await expect(recordDeliveries(repo, { tenantId: tenantA, reservationGroupId: 3, quoted })).rejects.toThrow(
      DeliveryTimeRequiredError,
    )
  })

  it('records each leg with its requested time and the derived half-day', async () => {
    const { quoted } = await quoteDeliveryRequests({ settings, requests: service(), gateway })
    const recorded = await recordDeliveries(repo, { tenantId: tenantA, reservationGroupId: 3, quoted })
    expect(recorded.map((d) => [d.leg, d.requestedTime, d.timeWindow])).toEqual([
      ['delivery', '09:30', 'morning'],
      ['collection', '14:00', 'afternoon'],
    ])
  })
})

describe('recording and the fee paid with the rental (D-74, D-65)', () => {
  it('records both legs with the road km; the fee joins the rental total once', async () => {
    const { quoted } = await quoteDeliveryRequests({ settings, requests: service(), gateway })
    const recorded = await recordDeliveries(repo, { tenantId: tenantA, reservationGroupId: 3, quoted })

    expect(recorded.map((d) => [d.leg, d.distanceKm, d.fee, d.outsideZone])).toEqual([
      ['delivery', 12, createMonetaryAmount(1800), false],
      ['collection', 12, createMonetaryAmount(0), false],
    ])
    expect(inZoneFeeTotal(recorded, 'EUR')).toEqual(createMonetaryAmount(1800))
  })

  it('leaves a call-me service out of the rental total: it is paid to the driver', async () => {
    const { quoted } = await quoteDeliveryRequests({
      settings,
      requests: service({ outsideZone: true }),
      gateway,
    })
    const recorded = await recordDeliveries(repo, { tenantId: tenantA, reservationGroupId: 3, quoted })
    expect(inZoneFeeTotal(recorded, 'EUR')).toEqual(createMonetaryAmount(0))
  })
})

// A call-me service recorded for a group, both legs.
async function callMeService(reservationGroupId = 9): Promise<Delivery[]> {
  const { quoted } = await quoteDeliveryRequests({
    settings,
    requests: service({ outsideZone: true, address: 'Senec, Nová 5' }),
    gateway,
  })
  return recordDeliveries(repo, { tenantId: tenantA, reservationGroupId, quoted })
}

describe('pricing a call-me service after the phone call (D-66, D-74, FR-34)', () => {
  it('prices the service once: the Delivery leg carries the price, the Collection leg 0', async () => {
    const [delivery, collection] = await callMeService()
    // Priced from either leg; the result is the same.
    const priced = await priceOutsideZoneDelivery(repo, {
      tenantId: tenantA,
      deliveryId: collection!.id,
      distanceKm: 20,
      settings,
      operatorId,
    })
    expect(priced).toMatchObject({ leg: 'collection', distanceKm: 20, fee: createMonetaryAmount(0) })
    expect(await repo.getDelivery(tenantA, delivery!.id)).toMatchObject({
      distanceKm: 20,
      fee: createMonetaryAmount(3000),
      pricedByOperatorId: operatorId,
    })
  })

  it('takes the driver fee on the Delivery leg only, and refuses re-pricing once it is attested', async () => {
    const [delivery, collection] = await callMeService()
    await priceOutsideZoneDelivery(repo, {
      tenantId: tenantA,
      deliveryId: delivery!.id,
      distanceKm: 20,
      settings,
      operatorId,
    })
    const paid = await attestDeliveryFeePayment(repo, {
      tenantId: tenantA,
      deliveryId: delivery!.id,
      method: 'cash',
      operatorId,
    })
    expect(paid).toMatchObject({ amount: createMonetaryAmount(3000), method: 'cash', operatorId })
    await expect(
      attestDeliveryFeePayment(repo, { tenantId: tenantA, deliveryId: collection!.id, method: 'cash', operatorId }),
    ).rejects.toThrow(OutsideZonePricingError)
    await expect(
      attestDeliveryFeePayment(repo, { tenantId: tenantA, deliveryId: delivery!.id, method: 'qr', operatorId }),
    ).rejects.toThrow(DeliveryFeeAlreadyAttestedError)
    await expect(
      priceOutsideZoneDelivery(repo, {
        tenantId: tenantA,
        deliveryId: collection!.id,
        distanceKm: 5,
        settings,
        operatorId,
      }),
    ).rejects.toThrow(DeliveryFeeAlreadyAttestedError)
  })

  it('refuses to price a map-priced leg, or to take a fee before pricing', async () => {
    const { quoted } = await quoteDeliveryRequests({ settings, requests: service(), gateway })
    const [mapPriced] = await recordDeliveries(repo, { tenantId: tenantA, reservationGroupId: 4, quoted })
    await expect(
      priceOutsideZoneDelivery(repo, {
        tenantId: tenantA,
        deliveryId: mapPriced!.id,
        distanceKm: 3,
        settings,
        operatorId,
      }),
    ).rejects.toThrow(OutsideZonePricingError)

    const [unpriced] = await callMeService()
    await expect(
      attestDeliveryFeePayment(repo, { tenantId: tenantA, deliveryId: unpriced!.id, method: 'cash', operatorId }),
    ).rejects.toThrow(OutsideZonePricingError)
  })

  it("cannot price another Tenant's service (FR-33)", async () => {
    const [delivery] = await callMeService()
    await expect(
      priceOutsideZoneDelivery(repo, {
        tenantId: tenantB,
        deliveryId: delivery!.id,
        distanceKm: 3,
        settings,
        operatorId,
      }),
    ).rejects.toThrow(DeliveryNotFoundError)
  })
})

describe('correcting the driver fee attestation (#237, P1, D-10, FR-33)', () => {
  const otherOperator = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'

  async function attestedLeg(reservationGroupId = 9) {
    const [leg] = await callMeService(reservationGroupId)
    await priceOutsideZoneDelivery(repo, {
      tenantId: tenantA,
      deliveryId: leg!.id,
      distanceKm: 20,
      settings,
      operatorId,
    })
    const original = await attestDeliveryFeePayment(repo, {
      tenantId: tenantA,
      deliveryId: leg!.id,
      method: 'cash',
      operatorId,
    })
    return { leg: leg!, original }
  }

  it('supersedes the attestation in force with a reason; the original stays', async () => {
    const { leg, original } = await attestedLeg()
    const corrected = await attestDeliveryFeePayment(repo, {
      tenantId: tenantA,
      deliveryId: leg.id,
      method: 'qr',
      operatorId: otherOperator,
      correction: { supersedesId: original.id, reason: '  Zákazník platil QR kódom ' },
    })
    expect(corrected).toMatchObject({
      method: 'qr',
      amount: createMonetaryAmount(3000),
      operatorId: otherOperator,
      supersedesId: original.id,
      correctionReason: 'Zákazník platil QR kódom',
    })

    const all = await repo.listFeePayments(tenantA, leg.id)
    expect(all).toHaveLength(2)
    expect(all[0]).toMatchObject({ id: original.id, method: 'cash', supersedesId: null })
    expect(currentDeliveryFeePayment(all)?.id).toBe(corrected.id)
  })

  it('re-prices a corrected km on the server and attests the new price', async () => {
    const { leg, original } = await attestedLeg()
    const corrected = await attestDeliveryFeePayment(repo, {
      tenantId: tenantA,
      deliveryId: leg.id,
      method: 'cash',
      operatorId,
      correction: { supersedesId: original.id, reason: 'Zlé km', distanceKm: 10 },
      settings,
    })
    expect(corrected.amount).toEqual(createMonetaryAmount(1500))
    expect(await repo.getDelivery(tenantA, leg.id)).toMatchObject({
      distanceKm: 10,
      fee: createMonetaryAmount(1500),
    })
    expect((await repo.listFeePayments(tenantA, leg.id))[0]!.amount).toEqual(createMonetaryAmount(3000))
  })

  it('keeps the price when the km is unchanged and needs no settings for it', async () => {
    const { leg, original } = await attestedLeg()
    const corrected = await attestDeliveryFeePayment(repo, {
      tenantId: tenantA,
      deliveryId: leg.id,
      method: 'card_terminal',
      operatorId,
      correction: { supersedesId: original.id, reason: 'Terminál', distanceKm: 20 },
    })
    expect(corrected.amount).toEqual(createMonetaryAmount(3000))
  })

  it('refuses a correction without a reason, of a superseded row, or a second original', async () => {
    const { leg, original } = await attestedLeg()
    await expect(
      attestDeliveryFeePayment(repo, {
        tenantId: tenantA,
        deliveryId: leg.id,
        method: 'qr',
        operatorId,
        correction: { supersedesId: original.id, reason: '   ' },
      }),
    ).rejects.toThrow(DeliveryFeeCorrectionError)

    await attestDeliveryFeePayment(repo, {
      tenantId: tenantA,
      deliveryId: leg.id,
      method: 'qr',
      operatorId,
      correction: { supersedesId: original.id, reason: 'QR' },
    })
    await expect(
      attestDeliveryFeePayment(repo, {
        tenantId: tenantA,
        deliveryId: leg.id,
        method: 'cash',
        operatorId,
        correction: { supersedesId: original.id, reason: 'znova' },
      }),
    ).rejects.toThrow(DeliveryFeeCorrectionError)
    await expect(
      attestDeliveryFeePayment(repo, { tenantId: tenantA, deliveryId: leg.id, method: 'cash', operatorId }),
    ).rejects.toThrow(DeliveryFeeAlreadyAttestedError)
  })

  it('refuses a correction with nothing to correct, or a km change without settings', async () => {
    const { leg, original } = await attestedLeg()
    await expect(
      attestDeliveryFeePayment(repo, {
        tenantId: tenantA,
        deliveryId: leg.id,
        method: 'cash',
        operatorId,
        correction: { supersedesId: original.id, reason: 'km', distanceKm: 5 },
      }),
    ).rejects.toThrow(DeliveryFeeCorrectionError)

    const [unpaid] = await callMeService(10)
    await priceOutsideZoneDelivery(repo, {
      tenantId: tenantA,
      deliveryId: unpaid!.id,
      distanceKm: 4,
      settings,
      operatorId,
    })
    await expect(
      attestDeliveryFeePayment(repo, {
        tenantId: tenantA,
        deliveryId: unpaid!.id,
        method: 'cash',
        operatorId,
        correction: { supersedesId: original.id, reason: 'cudzí záznam' },
      }),
    ).rejects.toThrow(DeliveryFeeCorrectionError)
  })

  it("cannot correct another Tenant's attestation (FR-33)", async () => {
    const { leg, original } = await attestedLeg()
    await expect(
      attestDeliveryFeePayment(repo, {
        tenantId: tenantB,
        deliveryId: leg.id,
        method: 'qr',
        operatorId,
        correction: { supersedesId: original.id, reason: 'pokus' },
      }),
    ).rejects.toThrow(DeliveryNotFoundError)
    expect(await repo.listFeePayments(tenantA, leg.id)).toHaveLength(1)
  })
})

describe('currentDeliveryFeePayment', () => {
  it('is null with no attestation', () => {
    expect(currentDeliveryFeePayment([])).toBeNull()
  })
})

describe('confirmDeliveryByPhone (D-80, D-75, #321)', () => {
  async function recordedLeg() {
    const { quoted } = await quoteDeliveryRequests({ settings, requests: service(), gateway })
    const [delivery] = await recordDeliveries(repo, {
      tenantId: tenantA,
      reservationGroupId: 9,
      quoted,
    })
    return delivery!
  }

  it('records the call, attributed to the Operator, keeping the requested time as asked', async () => {
    const leg = await recordedLeg()
    const confirmation = await confirmDeliveryByPhone(repo, {
      tenantId: tenantA,
      deliveryId: leg.id,
      operatorId,
      agreedTime: '10:30',
    })

    expect(confirmation).toMatchObject({ deliveryId: leg.id, operatorId, agreedTime: '10:30' })
    expect((await repo.getDelivery(tenantA, leg.id))!.requestedTime).toBe(leg.requestedTime)
  })

  it('refuses an agreed time the service does not offer', async () => {
    const leg = await recordedLeg()
    await expect(
      confirmDeliveryByPhone(repo, {
        tenantId: tenantA,
        deliveryId: leg.id,
        operatorId,
        agreedTime: '07:00',
      }),
    ).rejects.toThrow(DeliveryTimeNotOfferedError)
    await expect(
      confirmDeliveryByPhone(repo, {
        tenantId: tenantA,
        deliveryId: leg.id,
        operatorId,
        agreedTime: '10:15',
      }),
    ).rejects.toThrow(DeliveryTimeNotOfferedError)
  })

  it("refuses another Tenant's leg (FR-33)", async () => {
    const leg = await recordedLeg()
    await expect(
      confirmDeliveryByPhone(repo, {
        tenantId: tenantB,
        deliveryId: leg.id,
        operatorId,
        agreedTime: null,
      }),
    ).rejects.toThrow(DeliveryNotFoundError)
    expect(await repo.listPhoneConfirmations(tenantA, leg.id)).toHaveLength(0)
  })

  it('keeps the latest call in force; the time is agreed, else requested', async () => {
    const leg = await recordedLeg()
    await confirmDeliveryByPhone(repo, {
      tenantId: tenantA,
      deliveryId: leg.id,
      operatorId,
      agreedTime: '11:00',
    })
    await confirmDeliveryByPhone(repo, {
      tenantId: tenantA,
      deliveryId: leg.id,
      operatorId,
      agreedTime: null,
    })

    const current = currentPhoneConfirmation(await repo.listPhoneConfirmations(tenantA, leg.id))
    expect(current!.agreedTime).toBeNull()
    expect(effectiveDeliveryTime('09:30', current)).toBe('09:30')
    expect(effectiveDeliveryTime('09:30', { agreedTime: '11:00' })).toBe('11:00')
    expect(effectiveDeliveryTime('09:30', null)).toBe('09:30')
    expect(currentPhoneConfirmation([])).toBeNull()
  })
})
