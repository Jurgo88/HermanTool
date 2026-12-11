// Delivery and Collection (D-66, D-74; issues #217, #268). Every fee is
// computed here, on the server; a fee sent by a browser is never read (D-25).
//
// D-74: Delivery and Collection are one service, to one address. Its price
// is (flat fee, if set) + road km × per-km rate, the km measured from the
// Tenant's origin address by the maps provider at checkout. The whole price
// sits on the Delivery leg; the Collection leg carries 0 (it is included).
// It is paid with the rental fee, never discounted (D-65).
//
// When the price cannot be computed (no maps key, the address not found,
// beyond the Tenant's maximum distance, the provider down) the Customer
// asks to be called: D-66's outside-zone path. The group completes as an
// ordinary pickup request with no fee; after the phone call the Operator
// records the km once for the service, and the fee is paid to the driver on
// site and attested (PIN, amount, method) like an OnSitePayment.
//
// The handover itself is untouched: the driver is an Operator running the
// normal HandoverOut / HandoverIn (ID, condition photographs, AssetTag
// scan, deposit), so FR-19 and FR-20 hold without exception. This module
// never touches a RentalAgreement, a ConditionReport or capacity.
import { createMonetaryAmount, type MonetaryAmount, type TenantId } from '../_shared'
import type { LogisticsDeliveryRepository } from './repository'
import {
  DeliveryAddressNotFoundError,
  DeliveryAddressRequiredError,
  DeliveryBeyondMaxDistanceError,
  DeliveryDistanceUnavailableError,
  DeliveryServiceIncompleteError,
  DeliveryTimeNotOfferedError,
  DeliveryTimeRequiredError,
  DeliveryFeeAlreadyAttestedError,
  DeliveryFeeCorrectionError,
  DeliveryNotFoundError,
  DeliveryNotOfferedError,
  DuplicateDeliveryLegError,
  MunicipalityNameRequiredError,
  MunicipalityNameTakenError,
  MunicipalityNotInZoneError,
  OutsideZonePricingError,
  type Delivery,
  type DeliveryDistanceGateway,
  type DeliveryFeeCorrection,
  type DeliveryFeePayment,
  type DeliveryFeePaymentMethod,
  type DeliveryPhoneConfirmation,
  type DeliveryRequest,
  type DeliverySettings,
  type RequestedTime,
  type TimeWindow,
  type DeliveryZoneMunicipality,
} from './types'

const MAX_ADDRESS_LENGTH = 300
export const MAX_DISTANCE_KM = 1000

// D-75: the times a Customer may ask for, 08:00 to 17:00 in 30-minute
// steps, the same for Delivery and Collection. The owner's decision of
// 6 Dec 2026; it is not the opening hours (OQ #33 stays open).
const FIRST_DELIVERY_MINUTE = 8 * 60
const LAST_DELIVERY_MINUTE = 17 * 60
const DELIVERY_TIME_STEP_MINUTES = 30
export const DELIVERY_TIMES: readonly RequestedTime[] = Array.from(
  { length: (LAST_DELIVERY_MINUTE - FIRST_DELIVERY_MINUTE) / DELIVERY_TIME_STEP_MINUTES + 1 },
  (_, i) => {
    const minute = FIRST_DELIVERY_MINUTE + i * DELIVERY_TIME_STEP_MINUTES
    return `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`
  },
)

// D-75: the half-day a requested time falls in, kept beside the time for
// the legs recorded before D-75 (D-30 expand).
export function timeWindowOf(time: RequestedTime): TimeWindow {
  return time < '12:00' ? 'morning' : 'afternoon'
}

// D-75: a checkout refuses a leg without a requested time. Runs BEFORE
// anything is held, like quoteDeliveryRequests.
export function assertDeliveryTimesChosen(requests: DeliveryRequest[]): void {
  for (const request of requests) {
    if (request.requestedTime === null) throw new DeliveryTimeRequiredError(request.leg)
  }
}

// D-74: offered once the Tenant has set the per-km rate and the origin.
export function isDeliveryOffered(settings: DeliverySettings): boolean {
  return settings.perKmRate !== null && !!settings.originAddress?.trim()
}

// D-74: (flat fee, if set) + km × rate for the whole service, in the rate's
// currency (D-21).
export function priceDeliveryService(settings: DeliverySettings, distanceKm: number): MonetaryAmount {
  const rate = settings.perKmRate
  if (!rate) throw new DeliveryNotOfferedError()
  if (settings.flatFee && settings.flatFee.currency !== rate.currency) {
    throw new OutsideZonePricingError('the flat fee and the per-km rate are in different currencies')
  }
  if (!Number.isInteger(distanceKm) || distanceKm < 0 || distanceKm > MAX_DISTANCE_KM) {
    throw new OutsideZonePricingError(`distance must be a whole number of km, 0–${MAX_DISTANCE_KM}`)
  }
  return createMonetaryAmount((settings.flatFee?.amount ?? 0) + rate.amount * distanceKm, rate.currency)
}

export interface QuotedDelivery {
  request: DeliveryRequest
  fee: MonetaryAmount | null
  distanceKm: number | null
}

export interface DeliveryQuote {
  quoted: QuotedDelivery[]
  // The service's price and road km; null for a call-me request or none.
  fee: MonetaryAmount | null
  distanceKm: number | null
  // The provider's reading of the address, shown back to the Customer.
  destinationLabel: string | null
}

const NO_QUOTE: DeliveryQuote = { quoted: [], fee: null, distanceKm: null, destinationLabel: null }

// D-74: validates the checkout's request for the service and prices it from
// the road distance. Writes nothing, so it runs BEFORE anything is held.
// `gateway` is null when the maps provider is not configured: then only a
// call-me request is accepted.
export async function quoteDeliveryRequests(params: {
  settings: DeliverySettings
  requests: DeliveryRequest[]
  gateway: DeliveryDistanceGateway | null
}): Promise<DeliveryQuote> {
  const { settings, requests, gateway } = params
  if (requests.length === 0) return NO_QUOTE
  if (!isDeliveryOffered(settings)) throw new DeliveryNotOfferedError()

  const legs = new Set<string>()
  for (const request of requests) {
    if (legs.has(request.leg)) throw new DuplicateDeliveryLegError(request.leg)
    legs.add(request.leg)
    if (request.requestedTime !== null && !DELIVERY_TIMES.includes(request.requestedTime)) {
      throw new DeliveryTimeNotOfferedError(request.requestedTime)
    }
  }
  const address = requests[0]!.address.trim()
  if (!address || address.length > MAX_ADDRESS_LENGTH) throw new DeliveryAddressRequiredError()
  const sameService = requests.every(
    (r) => r.address.trim() === address && r.outsideZone === requests[0]!.outsideZone,
  )
  if (legs.size !== 2 || !sameService) throw new DeliveryServiceIncompleteError()

  const callMe = requests[0]!.outsideZone
  if (callMe) {
    return {
      ...NO_QUOTE,
      quoted: requests.map((r) => ({
        request: { ...r, municipalityId: null, address },
        fee: null,
        distanceKm: null,
      })),
    }
  }

  if (!gateway) throw new DeliveryDistanceUnavailableError()
  let road
  try {
    road = await gateway.roadDistance(settings.originAddress!.trim(), address, settings.originPosition)
  } catch {
    throw new DeliveryDistanceUnavailableError()
  }
  if (!road) throw new DeliveryAddressNotFoundError()
  if (settings.maxDistanceKm !== null && road.distanceKm > settings.maxDistanceKm) {
    throw new DeliveryBeyondMaxDistanceError(road.distanceKm, settings.maxDistanceKm)
  }
  const fee = priceDeliveryService(settings, road.distanceKm)
  return {
    quoted: requests.map((r) => ({
      request: { ...r, municipalityId: null, address },
      // The whole price on the Delivery leg; the Collection leg is included.
      fee: r.leg === 'delivery' ? fee : createMonetaryAmount(0, fee.currency),
      distanceKm: road.distanceKm,
    })),
    fee,
    distanceKm: road.distanceKm,
    destinationLabel: road.destinationLabel,
  }
}

// Records the quoted legs for a ReservationGroup just created at checkout.
export async function recordDeliveries(
  repo: LogisticsDeliveryRepository,
  params: {
    tenantId: TenantId
    reservationGroupId: number
    quoted: QuotedDelivery[]
  },
): Promise<Delivery[]> {
  assertDeliveryTimesChosen(params.quoted.map((q) => q.request))
  const recorded: Delivery[] = []
  for (const { request, fee, distanceKm } of params.quoted) {
    const requestedTime = request.requestedTime!
    recorded.push(
      await repo.insertDelivery(params.tenantId, {
        reservationGroupId: params.reservationGroupId,
        leg: request.leg,
        timeWindow: timeWindowOf(requestedTime),
        requestedTime,
        outsideZone: request.outsideZone,
        municipalityId: request.municipalityId,
        address: request.address,
        fee,
        distanceKm,
      }),
    )
  }
  return recorded
}

// The in-zone fees of a group, paid with the rental fee (never discounted,
// D-65). Outside-zone fees are paid to the driver and are not in here.
export function inZoneFeeTotal(
  deliveries: Delivery[],
  currency: MonetaryAmount['currency'],
): MonetaryAmount {
  const fees = deliveries.filter((d) => !d.outsideZone && d.fee !== null).map((d) => d.fee!)
  if (fees.some((fee) => fee.currency !== currency)) {
    throw new Error('Mixed currencies between the rental fee and a Delivery fee.')
  }
  return createMonetaryAmount(
    fees.reduce((sum, fee) => sum + fee.amount, 0),
    currency,
  )
}

// After the phone call: the Operator enters the km (FR-34 records who).
// D-74: the km price the whole service once. The Delivery leg carries the
// price, the group's other call-me leg 0. Re-pricing is allowed until a fee
// of the group has been attested as paid.
export async function priceOutsideZoneDelivery(
  repo: LogisticsDeliveryRepository,
  params: {
    tenantId: TenantId
    deliveryId: number
    distanceKm: number
    settings: DeliverySettings
    operatorId: string
  },
): Promise<Delivery> {
  const { tenantId } = params
  return repo.transaction(async (tx) => {
    const delivery = await tx.getDelivery(tenantId, params.deliveryId)
    if (!delivery) throw new DeliveryNotFoundError(params.deliveryId)
    if (!delivery.outsideZone) throw new OutsideZonePricingError('this leg is already priced at checkout')
    const legs = (await tx.listDeliveriesForGroup(tenantId, delivery.reservationGroupId)).filter(
      (leg) => leg.outsideZone,
    )
    for (const leg of legs) {
      if ((await tx.listFeePayments(tenantId, leg.id)).length > 0) {
        throw new DeliveryFeeAlreadyAttestedError(leg.id)
      }
    }
    const fee = priceDeliveryService(params.settings, params.distanceKm)
    const carrierId = (legs.find((leg) => leg.leg === 'delivery') ?? delivery).id
    let priced: Delivery = delivery
    for (const leg of legs) {
      const updated = await tx.setOutsideZonePrice(tenantId, leg.id, {
        distanceKm: params.distanceKm,
        fee: leg.id === carrierId ? fee : createMonetaryAmount(0, fee.currency),
        operatorId: params.operatorId,
      })
      if (leg.id === delivery.id) priced = updated
    }
    return priced
  })
}

// The attestation in force: the one no later attestation supersedes.
export function currentDeliveryFeePayment(
  payments: DeliveryFeePayment[],
): DeliveryFeePayment | null {
  const superseded = new Set(
    payments.map((p) => p.supersedesId).filter((id): id is number => id !== null),
  )
  const current = payments.filter((p) => !superseded.has(p.id))
  return current.sort((a, b) => b.id - a.id)[0] ?? null
}

// The driver attests the outside-zone fee received on site (PIN-resolved
// Operator, D-48). Amount is the server's price, never typed in.
//
// #237 (P1, D-10, D-65 pattern): a mistake is corrected by a new
// attestation that supersedes the one in force and says why. A wrong km
// is corrected in the same act — the leg is re-priced and the new
// attestation carries the new price, atomically. Only a correction may
// re-price an attested leg; priceOutsideZoneDelivery still refuses.
export async function attestDeliveryFeePayment(
  repo: LogisticsDeliveryRepository,
  params: {
    tenantId: TenantId
    deliveryId: number
    method: DeliveryFeePaymentMethod
    operatorId: string
    correction?: DeliveryFeeCorrection
    // Needed only to re-price a corrected km.
    settings?: DeliverySettings
  },
): Promise<DeliveryFeePayment> {
  const { tenantId, correction } = params
  return repo.transaction(async (tx) => {
    const delivery = await tx.getDelivery(tenantId, params.deliveryId)
    if (!delivery) throw new DeliveryNotFoundError(params.deliveryId)
    if (!delivery.outsideZone || !delivery.fee) {
      throw new OutsideZonePricingError('only a priced outside-zone leg is paid to the driver')
    }
    // D-74: the Collection leg of a service carries 0; nothing to receive.
    if (delivery.fee.amount === 0) {
      throw new OutsideZonePricingError('this leg is included in the service price')
    }

    const current = currentDeliveryFeePayment(await tx.listFeePayments(tenantId, delivery.id))
    let amount = delivery.fee
    if (!correction) {
      if (current) throw new DeliveryFeeAlreadyAttestedError(delivery.id)
    } else {
      if (!correction.reason.trim()) throw new DeliveryFeeCorrectionError('a reason is required')
      if (!current || current.id !== correction.supersedesId) {
        throw new DeliveryFeeCorrectionError('only the attestation in force can be corrected')
      }
      if (correction.distanceKm !== undefined && correction.distanceKm !== delivery.distanceKm) {
        if (!params.settings) throw new DeliveryFeeCorrectionError('re-pricing needs the fee settings')
        const fee = priceDeliveryService(params.settings, correction.distanceKm)
        const repriced = await tx.setOutsideZonePrice(tenantId, delivery.id, {
          distanceKm: correction.distanceKm,
          fee,
          operatorId: params.operatorId,
        })
        amount = repriced.fee ?? fee
      }
    }

    return tx.insertFeePayment(tenantId, {
      deliveryId: delivery.id,
      amount,
      method: params.method,
      operatorId: params.operatorId,
      supersedesId: correction?.supersedesId ?? null,
      correctionReason: correction ? correction.reason.trim() : null,
    })
  })
}

export async function addZoneMunicipality(
  repo: LogisticsDeliveryRepository,
  params: { tenantId: TenantId; name: string; operatorId: string },
): Promise<DeliveryZoneMunicipality> {
  const name = params.name.trim()
  if (!name) throw new MunicipalityNameRequiredError()
  const zone = await repo.listZone(params.tenantId)
  if (zone.some((m) => m.name.toLocaleLowerCase('sk') === name.toLocaleLowerCase('sk'))) {
    throw new MunicipalityNameTakenError(name)
  }
  return repo.insertZoneMunicipality(params.tenantId, { name, operatorId: params.operatorId })
}

export async function removeZoneMunicipality(
  repo: LogisticsDeliveryRepository,
  params: { tenantId: TenantId; id: number; operatorId: string },
): Promise<void> {
  const existing = await repo.getZoneMunicipality(params.tenantId, params.id)
  if (!existing) throw new MunicipalityNotInZoneError(params.id)
  await repo.markZoneMunicipalityRemoved(params.tenantId, params.id, params.operatorId)
}

// D-80 (#321): the Operator records the phone call D-75 asks for — no PIN
// (not money, not evidence), attributed to the signed-in Operator (FR-34,
// D-16). A different time agreed on the call must be one the service offers.
export async function confirmDeliveryByPhone(
  repo: LogisticsDeliveryRepository,
  params: {
    tenantId: TenantId
    deliveryId: number
    operatorId: string
    agreedTime: RequestedTime | null
  },
): Promise<DeliveryPhoneConfirmation> {
  const delivery = await repo.getDelivery(params.tenantId, params.deliveryId)
  if (!delivery) throw new DeliveryNotFoundError(params.deliveryId)
  if (params.agreedTime !== null && !DELIVERY_TIMES.includes(params.agreedTime)) {
    throw new DeliveryTimeNotOfferedError(params.agreedTime)
  }
  return repo.insertPhoneConfirmation(params.tenantId, {
    deliveryId: delivery.id,
    operatorId: params.operatorId,
    agreedTime: params.agreedTime,
  })
}

// The confirmation in force: the latest call.
export function currentPhoneConfirmation(
  confirmations: DeliveryPhoneConfirmation[],
): DeliveryPhoneConfirmation | null {
  return confirmations.reduce<DeliveryPhoneConfirmation | null>(
    (latest, c) => (latest === null || c.id > latest.id ? c : latest),
    null,
  )
}

// The time the leg will happen at: agreed on the call, else as requested.
export function effectiveDeliveryTime(
  requestedTime: RequestedTime | null,
  confirmation: Pick<DeliveryPhoneConfirmation, 'agreedTime'> | null,
): RequestedTime | null {
  return confirmation?.agreedTime ?? requestedTime
}
