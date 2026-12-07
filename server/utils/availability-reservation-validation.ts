// Zod schemas for Availability & Reservation's HTTP boundary (W1, W2;
// FR-06, FR-09, D-35). Validation happens here, not in Vue components
// (D-25) — imported only by server/api/reservations/* route handlers.
import { z } from 'zod'
import {
  InvalidRentalPeriodError,
  parseClockMinute,
  type RentalPeriod,
} from '../contexts/availability-reservation'

// D-67 (#287): an intra-day period also carries "HH:MM" start and end
// times; the server turns them into minutes (D-51). Both or neither.
export const rentalPeriodSchema = z.object({
  startDay: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  endDay: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  startTime: z
    .string()
    .regex(/^\d{2}:\d{2}$/)
    .optional(),
  endTime: z
    .string()
    .regex(/^\d{2}:\d{2}$/)
    .optional(),
})

export function toRentalPeriod(input: z.infer<typeof rentalPeriodSchema>): RentalPeriod {
  const { startDay, endDay, startTime, endTime } = input
  if (startTime === undefined && endTime === undefined) return { startDay, endDay }
  const startMinute = startTime === undefined ? null : parseClockMinute(startTime)
  const endMinute = endTime === undefined ? null : parseClockMinute(endTime)
  if (startMinute === null || endMinute === null)
    throw new InvalidRentalPeriodError({ startDay, endDay })
  return { startDay, endDay, startMinute, endMinute }
}

// D-14, W1: "the Visitor becomes a Customer" at checkout commitment —
// name/email/phone are collected here because this is the earliest (and,
// per D-23, the only guaranteed) point the platform ever has an address
// to send the confirmation/self-service link to. Deeper validation (a
// real email shape check, non-empty name/phone) is
// server/contexts/customer-identity-compliance/customer.ts's job — this
// only rejects malformed request shapes.
const customerDetailsSchema = z.object({
  name: z.string(),
  email: z.string(),
  phone: z.string(),
})

// D-66: one leg of Delivery/Collection as the Customer asks for it. D-75:
// the requested time "HH:MM"; null while still being chosen (a quote prices
// the address only). Which times are offered is the domain's check.
export const deliveryRequestSchema = z.object({
  leg: z.enum(['delivery', 'collection']),
  requestedTime: z
    .string()
    .regex(/^\d{2}:\d{2}$/)
    .nullable(),
  outsideZone: z.boolean(),
  municipalityId: z.number().int().positive().nullable(),
  address: z.string().max(300),
})

// FR-06: a checkout covering n AssetTypes produces one ReservationGroup
// and n Reservations. Deeper validation (real calendar dates, endDay not
// before startDay, capacity) is the domain layer's job (D-25) — this only
// rejects malformed request shapes.
export const checkoutReservationGroupBodySchema = z.object({
  lines: z
    .array(
      z.object({
        assetTypeId: z.number().int().positive(),
        period: rentalPeriodSchema.transform(toRentalPeriod),
      }),
    )
    .min(1),
  customer: customerDetailsSchema,
  // D-65: online now (Stripe) or on site at pickup. Online when absent.
  paymentMethod: z.enum(['online', 'on_site']).default('online'),
  // #216: the unticked-by-default opt-in and the version of its text. A
  // missing field records nothing (never consent).
  marketingConsent: z.boolean().optional(),
  marketingConsentVersion: z.string().max(100).optional(),
  // D-66: Delivery and/or Collection; fees are computed on the server and
  // a client-sent fee is never read (there is no field for one).
  deliveries: z.array(deliveryRequestSchema).max(2).default([]),
})

// D-35: termsVersion is an opaque, non-empty identifier — see
// server/contexts/availability-reservation/reservation.ts for why its
// content is never validated here.
export const acceptTermsBodySchema = z.object({
  termsVersion: z.string().min(1),
})
