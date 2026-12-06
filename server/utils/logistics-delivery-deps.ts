// Logistics & Delivery's HTTP plumbing (D-66; #217): the repository on the
// shared connection (D-39) and the typed-error translation.
import { createError, getRouterParam, type H3Event } from 'h3'
import { useRuntimeConfig } from '#imports'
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
  LogisticsDeliveryError,
  MunicipalityNameRequiredError,
  MunicipalityNameTakenError,
  MunicipalityNotInZoneError,
  OutsideZonePricingError,
  createMapyDistanceGateway,
  createPostgresLogisticsDeliveryRepository,
  type AddressSuggestGateway,
  type DeliveryDistanceGateway,
} from '../contexts/logistics-delivery'
import { getSharedDatabaseClient } from './db'

export function createLogisticsDeliveryDeps(event: H3Event) {
  const sql = getSharedDatabaseClient(useRuntimeConfig(event).databaseUrl)
  return { repo: createPostgresLogisticsDeliveryRepository(sql), sql }
}

// D-74: the maps provider, or null when no key is configured — then the
// checkout accepts only a call-me request.
export function createDeliveryDistanceGateway(event: H3Event): DeliveryDistanceGateway | null {
  const apiKey = useRuntimeConfig(event).mapyApiKey
  return apiKey ? createMapyDistanceGateway({ apiKey }) : null
}

// D-74 (#271): address suggestions from the same provider; null without a key.
export function createAddressSuggestGateway(event: H3Event): AddressSuggestGateway | null {
  const apiKey = useRuntimeConfig(event).mapyApiKey
  return apiKey ? createMapyDistanceGateway({ apiKey }) : null
}

export function getPositiveIdParam(event: H3Event, name: string): number {
  const raw = getRouterParam(event, name)
  const id = Number(raw)
  if (!raw || !Number.isInteger(id) || id <= 0) {
    throw createError({ statusCode: 400, statusMessage: `Invalid ${name}.` })
  }
  return id
}

export function translateLogisticsDeliveryError(err: unknown): never {
  const reply = (statusCode: number, e: Error) =>
    createError({ statusCode, statusMessage: e.message, data: { code: e.constructor.name } })
  if (err instanceof DeliveryNotFoundError) throw reply(404, err)
  // D-74: the maps provider did not answer.
  if (err instanceof DeliveryDistanceUnavailableError) throw reply(503, err)
  if (
    err instanceof DeliveryNotOfferedError ||
    err instanceof DeliveryFeeAlreadyAttestedError ||
    err instanceof DeliveryFeeCorrectionError ||
    err instanceof MunicipalityNameTakenError
  ) {
    throw reply(409, err)
  }
  if (
    err instanceof MunicipalityNotInZoneError ||
    err instanceof DeliveryAddressRequiredError ||
    err instanceof DeliveryAddressNotFoundError ||
    err instanceof DeliveryBeyondMaxDistanceError ||
    err instanceof DeliveryServiceIncompleteError ||
    err instanceof DeliveryTimeRequiredError ||
    err instanceof DeliveryTimeNotOfferedError ||
    err instanceof DuplicateDeliveryLegError ||
    err instanceof OutsideZonePricingError ||
    err instanceof MunicipalityNameRequiredError ||
    err instanceof LogisticsDeliveryError
  ) {
    throw reply(400, err)
  }
  throw err
}
