// Domain types for Logistics & Delivery (D-66; issue #217). See ./index.ts.
import type { MonetaryAmount, TenantId } from '../_shared'

// Delivery takes a ReservationGroup's Assets to the Customer on the first
// day of its RentalPeriod; Collection fetches them back on the last day.
export type DeliveryLeg = 'delivery' | 'collection'

// The half-day a leg falls in. D-75: derived by the server from the
// requested time (before 12:00 = morning); kept for the legs recorded before
// D-75 and until a contract step drops it (D-30).
export type TimeWindow = 'morning' | 'afternoon'

// D-75: the time the Customer asks for, "HH:MM", one of DELIVERY_TIMES
// (./delivery.ts). A requested time: the Operator confirms it by phone and
// may agree another.
export type RequestedTime = string

export interface DeliveryZoneMunicipality {
  id: number
  tenantId: TenantId
  name: string
}

// Tenant policy values (D-21). D-74: the price is (flatFee, if set) +
// road km × perKmRate, measured from originAddress. Without the rate or the
// origin no Delivery is offered. maxDistanceKm null = no limit; beyond it
// the Customer asks to be called.
export interface DeliverySettings {
  flatFee: MonetaryAmount | null
  perKmRate: MonetaryAmount | null
  originAddress: string | null
  maxDistanceKm: number | null
  // #276: the origin's coordinates, when known (from OpenStreetMap, never a
  // stored maps-provider result). Saves locating the origin on each request.
  originPosition?: GeoPosition | null
}

export interface GeoPosition {
  lon: number
  lat: number
}

// D-74: the road distance between two addresses, from the maps provider
// (./mapy-gateway.ts). Null when the destination is not found as an address.
export interface RoadDistance {
  distanceKm: number
  // The address the provider matched, shown back to the Customer; never stored.
  destinationLabel: string
}

export interface DeliveryDistanceGateway {
  // `originPosition`, when given, is used instead of locating `origin`.
  roadDistance(
    origin: string,
    destination: string,
    originPosition?: GeoPosition | null,
  ): Promise<RoadDistance | null>
}

// D-74 (#271): address suggestions while the Customer types.
export interface AddressSuggestGateway {
  // Prefers addresses near `near` (the Tenant's shop): its coordinates, or
  // its address to be located first.
  suggestAddresses(text: string, near?: GeoPosition | string | null): Promise<string[]>
}

export interface Delivery {
  id: number
  tenantId: TenantId
  reservationGroupId: number
  leg: DeliveryLeg
  timeWindow: TimeWindow
  // D-75: null on legs recorded before D-75 (they carry the half-day only).
  requestedTime: RequestedTime | null
  outsideZone: boolean
  municipalityId: number | null
  address: string
  // Null outside the zone until the Operator prices it after the call.
  fee: MonetaryAmount | null
  distanceKm: number | null
  pricedByOperatorId: string | null
  pricedAt: Date | null
}

// What the Customer asks for at checkout, per leg. D-75: the time may be
// missing while the Customer is still choosing (a quote prices the address
// only); a checkout refuses a leg without one.
export interface DeliveryRequest {
  leg: DeliveryLeg
  requestedTime: RequestedTime | null
  outsideZone: boolean
  municipalityId: number | null
  address: string
}

// D-80 (#321): the Operator's phone call confirming a leg's time (D-75).
// Append-only: a later call is a new confirmation, and the latest is in
// force. The Customer's request on the Delivery stays as asked.
export interface DeliveryPhoneConfirmation {
  id: number
  tenantId: TenantId
  deliveryId: number
  operatorId: string
  confirmedAt: Date
  // A different time agreed on the call; null = the requested time stands.
  agreedTime: RequestedTime | null
}

export type DeliveryFeePaymentMethod = 'cash' | 'card_terminal' | 'qr'

export interface DeliveryFeePayment {
  id: number
  tenantId: TenantId
  deliveryId: number
  amount: MonetaryAmount
  method: DeliveryFeePaymentMethod
  operatorId: string
  attestedAt: Date
  // P1/D-10 (#237): a correction names the attestation it supersedes.
  supersedesId: number | null
  correctionReason: string | null
}

// What a correction changes: the method, and optionally the km — the
// amount is still the server's price (D-25), never typed in.
export interface DeliveryFeeCorrection {
  supersedesId: number
  reason: string
  distanceKm?: number
}

export class LogisticsDeliveryError extends Error {
  constructor(message: string) {
    super(message)
    this.name = new.target.name
  }
}

export class DeliveryNotOfferedError extends LogisticsDeliveryError {
  constructor() {
    super('Delivery and Collection are not offered: the Tenant has not set the per-km rate and the origin address.')
  }
}

// D-74: Delivery and Collection are one service for now; both legs come
// together, to the same address.
export class DeliveryServiceIncompleteError extends LogisticsDeliveryError {
  constructor() {
    super('Delivery and Collection are one service: request both legs, to the same address.')
  }
}

// D-75: every leg of a checkout names its requested time.
export class DeliveryTimeRequiredError extends LogisticsDeliveryError {
  constructor(leg: DeliveryLeg) {
    super(`The ${leg} needs a requested time.`)
  }
}

// D-75: a requested time outside DELIVERY_TIMES (08:00–17:00, 30-minute steps).
export class DeliveryTimeNotOfferedError extends LogisticsDeliveryError {
  constructor(time: string) {
    super(`${time} is not a time Delivery and Collection are offered at.`)
  }
}

export class DeliveryAddressNotFoundError extends LogisticsDeliveryError {
  constructor() {
    super('The delivery address was not found on the map.')
  }
}

export class DeliveryBeyondMaxDistanceError extends LogisticsDeliveryError {
  constructor(
    readonly distanceKm: number,
    readonly maxDistanceKm: number,
  ) {
    super(`The address is ${distanceKm} km away, beyond the ${maxDistanceKm} km the Tenant delivers to.`)
  }
}

export class DeliveryDistanceUnavailableError extends LogisticsDeliveryError {
  constructor() {
    super('The road distance cannot be computed right now.')
  }
}

export class MunicipalityNotInZoneError extends LogisticsDeliveryError {
  constructor(municipalityId: number | null) {
    super(`Municipality ${municipalityId ?? '(none)'} is not in this Tenant's DeliveryZone.`)
  }
}

export class DeliveryAddressRequiredError extends LogisticsDeliveryError {
  constructor() {
    super('A Delivery or Collection needs an address (street, or the place outside the zone).')
  }
}

export class DuplicateDeliveryLegError extends LogisticsDeliveryError {
  constructor(leg: DeliveryLeg) {
    super(`A ReservationGroup has at most one ${leg}.`)
  }
}

export class DeliveryNotFoundError extends LogisticsDeliveryError {
  constructor(deliveryId: number) {
    super(`Delivery ${deliveryId} does not exist for this Tenant.`)
  }
}

export class OutsideZonePricingError extends LogisticsDeliveryError {
  constructor(detail: string) {
    super(`Outside-zone pricing refused: ${detail}.`)
  }
}

export class MunicipalityNameRequiredError extends LogisticsDeliveryError {
  constructor() {
    super('A municipality needs a name.')
  }
}

export class MunicipalityNameTakenError extends LogisticsDeliveryError {
  constructor(name: string) {
    super(`"${name}" is already in the DeliveryZone.`)
  }
}

export class DeliveryFeeAlreadyAttestedError extends LogisticsDeliveryError {
  constructor(deliveryId: number) {
    super(
      `The fee for Delivery ${deliveryId} is already attested; correct it with a new attestation that supersedes it.`,
    )
  }
}

export class DeliveryFeeCorrectionError extends LogisticsDeliveryError {
  constructor(detail: string) {
    super(`Delivery fee correction refused: ${detail}.`)
  }
}
