// Logistics & Delivery — opened by D-66 (issue #217) in the narrowest form
// Part 1 §3 allows: Delivery, Collection and the DeliveryZone. Depots and
// everything else stay [Future]. Supersedes A-01.
//
// Dependency direction: downstream of Availability & Reservation — a
// Delivery belongs to one ReservationGroup and never holds capacity. This
// context imports no other context; the composition root joins it to the
// group, the Customer and the e-mails.
export type {
  AddressSuggestGateway,
  Delivery,
  DeliveryDistanceGateway,
  DeliveryFeeCorrection,
  DeliveryFeePayment,
  DeliveryFeePaymentMethod,
  DeliveryPhoneConfirmation,
  DeliveryLeg,
  DeliveryRequest,
  DeliverySettings,
  DeliveryZoneMunicipality,
  GeoPosition,
  RequestedTime,
  RoadDistance,
  TimeWindow,
} from './types'
export {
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
  LogisticsDeliveryError,
  MunicipalityNameRequiredError,
  MunicipalityNameTakenError,
  MunicipalityNotInZoneError,
  OutsideZonePricingError,
} from './types'
export type { LogisticsDeliveryRepository, NewDelivery } from './repository'
export { createPostgresLogisticsDeliveryRepository } from './repository'
export {
  SHOP_MAP_SIZE,
  createMapyDistanceGateway,
  createMapyStaticMapGateway,
  type StaticMapImage,
} from './mapy-gateway'
export type { DeliveryQuote, QuotedDelivery } from './delivery'
export {
  DELIVERY_TIMES,
  MAX_DISTANCE_KM,
  addZoneMunicipality,
  assertDeliveryTimesChosen,
  attestDeliveryFeePayment,
  confirmDeliveryByPhone,
  currentPhoneConfirmation,
  effectiveDeliveryTime,
  currentDeliveryFeePayment,
  inZoneFeeTotal,
  isDeliveryOffered,
  priceDeliveryService,
  priceOutsideZoneDelivery,
  quoteDeliveryRequests,
  recordDeliveries,
  removeZoneMunicipality,
  timeWindowOf,
} from './delivery'
