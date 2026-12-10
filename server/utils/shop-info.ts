// The Tenant's public shop information for the public surface (D-59;
// issues #301, #302, #303; client feedback 7 Dec 2026): opening hours —
// which are also the pickup and return hours — the public phone and e-mail,
// the shop address and how to find it on a map.
//
// Pure functions only: the route reads the Tenant settings and hands them
// here, so the shape a Visitor may see is decided in one tested place and
// nothing else from the settings leaks out (fees, caps, buffers, Operator).
import type { OpeningHours } from '../contexts/availability-reservation'
import { formatClockMinute } from '../contexts/availability-reservation'
import type { TenantSettings } from './tenant-settings'

export class InvalidPublicContactError extends Error {
  override readonly name = 'InvalidPublicContactError'
}

// Mirrors the tenant_settings_public_contact check (migration 20261210120000).
const PHONE_PATTERN = /^\+?[0-9 ]{6,20}$/
const EMAIL_PATTERN = /^[^@\s]+@[^@\s]+\.[^@\s]+$/

// Blank clears a value; whitespace in a phone number is collapsed so the
// Operator may type it as they read it ("+421 911 503 696").
export function normalisePublicContact(params: { phone: string | null; email: string | null }): {
  phone: string | null
  email: string | null
} {
  const phone = params.phone?.trim().replace(/\s+/g, ' ') || null
  const email = params.email?.trim() || null
  if (phone !== null && !PHONE_PATTERN.test(phone)) {
    throw new InvalidPublicContactError(
      'The public phone is digits and spaces, optionally after +.',
    )
  }
  if (email !== null && (email.length > 254 || !EMAIL_PATTERN.test(email))) {
    throw new InvalidPublicContactError('The public e-mail is not an e-mail address.')
  }
  return { phone, email }
}

export type Weekday = '1' | '2' | '3' | '4' | '5' | '6' | '7'
export type OpeningHoursClock = Record<Weekday, { open: string; close: string } | null>

// Minutes from midnight become "HH:MM"; the page computes no time (D-51).
export function openingHoursClockOf(hours: OpeningHours | null): OpeningHoursClock | null {
  if (!hours) return null
  const weekdays: Weekday[] = ['1', '2', '3', '4', '5', '6', '7']
  return Object.fromEntries(
    weekdays.map((weekday) => {
      const day = hours[Number(weekday) as 1]
      return [
        weekday,
        day ? { open: formatClockMinute(day.open), close: formatClockMinute(day.close) } : null,
      ]
    }),
  ) as OpeningHoursClock
}

// Mapy.com documented URLs (no key, freely available): a marker at the
// shop when its position is known, otherwise a search for the address.
const MAPY_URL = 'https://mapy.com/fnc/v1'
export function mapyLinkOf(
  position: { lon: number; lat: number } | null,
  address: string | null,
): string | null {
  if (position) {
    const query = new URLSearchParams({
      mapset: 'basic',
      center: `${position.lon},${position.lat}`,
      zoom: '16',
      marker: 'true',
    })
    return `${MAPY_URL}/showmap?${query.toString()}`
  }
  if (address) return `${MAPY_URL}/search?${new URLSearchParams({ query: address }).toString()}`
  return null
}

export interface ShopInfoView {
  openingHours: OpeningHoursClock | null
  phone: string | null
  // "tel:+421911503696": the dialable form, derived here so the page
  // builds no link from a stored value.
  phoneHref: string | null
  email: string | null
  address: string | null
  // True when /shop-map can draw the static map (key configured and the
  // shop's position known); otherwise the page shows the link only.
  mapAvailable: boolean
  mapLink: string | null
}

export function shopInfoOf(
  settings: TenantSettings,
  options: { mapConfigured: boolean },
): ShopInfoView {
  const position = settings.deliveryOriginPosition
  const address = settings.deliveryOriginAddress
  return {
    openingHours: openingHoursClockOf(settings.openingHours),
    phone: settings.publicPhone,
    phoneHref: settings.publicPhone ? `tel:${settings.publicPhone.replace(/\s+/g, '')}` : null,
    email: settings.publicEmail,
    address,
    mapAvailable: options.mapConfigured && position !== null,
    mapLink: mapyLinkOf(position, address),
  }
}
