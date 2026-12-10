// The anti-corruption layer to Mapy.com (Seznam.cz, a.s.; D-74). The one
// file permitted to call it. Endpoints and fields follow the provider's
// published OpenAPI specs:
//   GET /v1/geocode?query&lang&limit&type&preferNear -> { items: [{ name, location, type, position: { lon, lat } }] }
//   GET /v1/routing/route?start=lon,lat&end=lon,lat&routeType=car_fast -> { length (m), duration (s) }
//   GET /v1/suggest?query&lang&limit&type&preferBBox -> { items: [{ name, location }] }
// The key travels in the X-Mapy-Api-Key header, never in a URL that could
// end up in a log.
//
// The provider's terms forbid storing or caching API results (§4.6.2), so
// nothing here is cached: every quote asks afresh. Error messages never
// carry the address (Sentry scrubbing is a second line, D-29).
import type {
  AddressSuggestGateway,
  DeliveryDistanceGateway,
  GeoPosition,
  RoadDistance,
} from './types'

const BASE_URL = 'https://api.mapy.com'
const DEFAULT_TIMEOUT_MS = 8000
// Slovakia's bounding box (lon/lat), a fixed preference for suggestions —
// not a filter, and not an API result, so nothing is cached.
const SLOVAKIA_BBOX = ['16.83', '47.73', '22.57', '49.61']
const SUGGESTION_LIMIT = '5'

interface GeocodeItem {
  name?: string
  location?: string
  type?: string
  position?: { lon?: number; lat?: number }
}

interface Point {
  lon: number
  lat: number
  label: string
}

export function createMapyDistanceGateway(params: {
  apiKey: string
  fetch?: typeof fetch
  timeoutMs?: number
}): DeliveryDistanceGateway & AddressSuggestGateway {
  const doFetch = params.fetch ?? fetch
  const timeoutMs = params.timeoutMs ?? DEFAULT_TIMEOUT_MS

  async function getJson(path: string, query: URLSearchParams): Promise<unknown> {
    const response = await doFetch(`${BASE_URL}${path}?${query.toString()}`, {
      headers: { 'X-Mapy-Api-Key': params.apiKey, Accept: 'application/json' },
      signal: AbortSignal.timeout(timeoutMs),
    })
    if (!response.ok) throw new Error(`Mapy.com ${path} answered ${response.status}`)
    return response.json()
  }

  // The first result that is a full address (street or house number), or
  // null: a municipality or street alone is too vague to price.
  async function geocodeAddress(text: string, near?: GeoPosition): Promise<Point | null> {
    const query = new URLSearchParams({ query: text.slice(0, 150), lang: 'sk', limit: '1' })
    query.append('type', 'regional.address')
    if (near) {
      query.append('preferNear', String(near.lon))
      query.append('preferNear', String(near.lat))
    }
    const body = (await getJson('/v1/geocode', query)) as { items?: GeocodeItem[] }
    const item = body.items?.[0]
    const lon = item?.position?.lon
    const lat = item?.position?.lat
    if (!item || typeof lon !== 'number' || typeof lat !== 'number') return null
    const label = [item.name, item.location].filter(Boolean).join(', ')
    return { lon, lat, label }
  }

  return {
    // D-74 (#271): full addresses as the Customer types, for the checkout's
    // address field. Each answer is "name, location", the form the geocoder
    // resolves again when the service is priced.
    // #274: near the Tenant's origin first (the provider prefers, never
    // filters). The origin is looked up afresh each time (no caching, §4.6.2);
    // without it, or when it is not found, Slovakia as a whole is preferred.
    async suggestAddresses(text: string, origin?: GeoPosition | string | null): Promise<string[]> {
      const query = new URLSearchParams({
        query: text.slice(0, 150),
        lang: 'sk',
        limit: SUGGESTION_LIMIT,
      })
      query.append('type', 'regional.address')
      // #276: known coordinates cost no call; an address is located first.
      const near =
        typeof origin === 'string'
          ? origin.trim()
            ? await geocodeAddress(origin)
            : null
          : (origin ?? null)
      if (near) {
        query.append('preferNear', String(near.lon))
        query.append('preferNear', String(near.lat))
      } else {
        for (const value of SLOVAKIA_BBOX) query.append('preferBBox', value)
      }
      const body = (await getJson('/v1/suggest', query)) as { items?: GeocodeItem[] }
      return (body.items ?? [])
        .map((item) => [item.name, item.location].filter(Boolean).join(', '))
        .filter((label) => label.length > 0)
    },

    async roadDistance(
      origin: string,
      destination: string,
      originPosition?: GeoPosition | null,
    ): Promise<RoadDistance | null> {
      const from = originPosition ?? (await geocodeAddress(origin))
      // The Tenant's own address must resolve; if it does not, the setting
      // is wrong and no Customer address can be priced.
      if (!from) throw new Error('Mapy.com did not find the origin address')
      const to = await geocodeAddress(destination, from)
      if (!to) return null

      const query = new URLSearchParams({
        start: `${from.lon},${from.lat}`,
        end: `${to.lon},${to.lat}`,
        routeType: 'car_fast',
      })
      const body = (await getJson('/v1/routing/route', query)) as { length?: unknown }
      // A routing error comes back as { detail: [...] } with no length: no road route.
      if (typeof body.length !== 'number' || body.length < 0) return null
      return { distanceKm: Math.ceil(body.length / 1000), destinationLabel: to.label }
    },
  }
}

// D-59 (#302): the static map of the shop for S-01, drawn by Mapy.com
//   GET /v1/static/map?lon&lat&zoom&width&height&scale&mapset&markers -> image
// Fetched server-side so the key never reaches the browser and the Visitor's
// browser makes no third-party request and gets no cookie (D-42). Not cached
// here (§4.6.2); the route lets only the Visitor's own browser keep it.
export interface StaticMapImage {
  body: ArrayBuffer
  contentType: string
}

export const SHOP_MAP_SIZE = { width: 640, height: 360 } as const

export function createMapyStaticMapGateway(params: {
  apiKey: string
  fetch?: typeof fetch
  timeoutMs?: number
}) {
  const doFetch = params.fetch ?? fetch
  const timeoutMs = params.timeoutMs ?? DEFAULT_TIMEOUT_MS
  return {
    async shopMap(position: GeoPosition): Promise<StaticMapImage> {
      const query = new URLSearchParams({
        lon: String(position.lon),
        lat: String(position.lat),
        zoom: '15',
        width: String(SHOP_MAP_SIZE.width),
        height: String(SHOP_MAP_SIZE.height),
        scale: '2',
        mapset: 'basic',
        markers: `color:red;size:normal;${position.lon},${position.lat}`,
      })
      const response = await doFetch(`${BASE_URL}/v1/static/map?${query.toString()}`, {
        headers: { 'X-Mapy-Api-Key': params.apiKey, Accept: 'image/*' },
        signal: AbortSignal.timeout(timeoutMs),
      })
      if (!response.ok) throw new Error(`Mapy.com /v1/static/map answered ${response.status}`)
      return {
        body: await response.arrayBuffer(),
        contentType: response.headers.get('content-type') ?? 'image/png',
      }
    },
  }
}
