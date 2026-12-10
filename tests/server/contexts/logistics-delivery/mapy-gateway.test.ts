// The Mapy.com anti-corruption layer (D-74, #268), against a fake fetch:
// the requests follow the provider's OpenAPI specs, the key stays out of
// the URL, nothing is cached, and failures never carry the address.
import { describe, expect, it } from 'vitest'
import {
  createMapyDistanceGateway,
  createMapyStaticMapGateway,
} from '../../../../server/contexts/logistics-delivery/mapy-gateway'

interface Call {
  url: URL
  headers: Record<string, string>
}

function fakeFetch(answers: ((url: URL) => { status?: number; body: unknown })[]) {
  const calls: Call[] = []
  let i = 0
  const fetchFn = (async (input: string, init?: RequestInit) => {
    const url = new URL(input)
    calls.push({ url, headers: init?.headers as Record<string, string> })
    const answer = answers[i++]!(url)
    return new Response(JSON.stringify(answer.body), { status: answer.status ?? 200 })
  }) as unknown as typeof fetch
  return { fetchFn, calls }
}

const origin = {
  items: [
    {
      name: 'Májová 103',
      location: 'Jacovce, Slovensko',
      type: 'regional.address',
      position: { lon: 18.15, lat: 48.59 },
    },
  ],
}
const destination = {
  items: [
    {
      name: 'Hlavná 1',
      location: 'Topoľčany, Slovensko',
      type: 'regional.address',
      position: { lon: 18.17, lat: 48.56 },
    },
  ],
}

describe('createMapyDistanceGateway (D-74)', () => {
  it('geocodes both addresses, routes by car and rounds the metres up to whole km', async () => {
    const { fetchFn, calls } = fakeFetch([
      () => ({ body: origin }),
      () => ({ body: destination }),
      () => ({ body: { length: 11_200, duration: 900, geometry: {} } }),
    ])
    const gateway = createMapyDistanceGateway({ apiKey: 'secret-key', fetch: fetchFn })

    const road = await gateway.roadDistance('Májová 103, 956 21 Jacovce', 'Hlavná 1, Topoľčany')

    expect(road).toEqual({ distanceKm: 12, destinationLabel: 'Hlavná 1, Topoľčany, Slovensko' })
    expect(calls.map((c) => c.url.pathname)).toEqual([
      '/v1/geocode',
      '/v1/geocode',
      '/v1/routing/route',
    ])
    expect(calls[0]!.url.searchParams.get('query')).toBe('Májová 103, 956 21 Jacovce')
    expect(calls[0]!.url.searchParams.getAll('type')).toEqual(['regional.address'])
    expect(calls[0]!.url.searchParams.get('lang')).toBe('sk')
    // The destination is looked up near the origin.
    expect(calls[1]!.url.searchParams.getAll('preferNear')).toEqual(['18.15', '48.59'])
    expect(calls[2]!.url.searchParams.get('start')).toBe('18.15,48.59')
    expect(calls[2]!.url.searchParams.get('end')).toBe('18.17,48.56')
    expect(calls[2]!.url.searchParams.get('routeType')).toBe('car_fast')
    for (const call of calls) {
      expect(call.headers['X-Mapy-Api-Key']).toBe('secret-key')
      expect(call.url.toString()).not.toContain('secret-key')
    }
  })

  it('answers null when the destination is not an address, or there is no road route', async () => {
    const notFound = fakeFetch([() => ({ body: origin }), () => ({ body: { items: [] } })])
    expect(
      await createMapyDistanceGateway({ apiKey: 'k', fetch: notFound.fetchFn }).roadDistance(
        'Májová 103',
        'xyz',
      ),
    ).toBeNull()

    const noRoute = fakeFetch([
      () => ({ body: origin }),
      () => ({ body: destination }),
      () => ({ body: { detail: [{ msg: 'Route not found', errorCode: 404 }] } }),
    ])
    expect(
      await createMapyDistanceGateway({ apiKey: 'k', fetch: noRoute.fetchFn }).roadDistance(
        'Májová 103',
        'Hlavná 1',
      ),
    ).toBeNull()
  })

  it('throws, without the address in the message, when the provider fails or the origin is unknown', async () => {
    const down = fakeFetch([() => ({ status: 401, body: { detail: [{ msg: 'Unauthorized' }] } })])
    const err = await createMapyDistanceGateway({ apiKey: 'k', fetch: down.fetchFn })
      .roadDistance('Májová 103', 'Hlavná 1, Topoľčany')
      .catch((e: Error) => e)
    expect(err).toBeInstanceOf(Error)
    expect((err as Error).message).not.toContain('Hlavná')

    const noOrigin = fakeFetch([() => ({ body: { items: [] } })])
    await expect(
      createMapyDistanceGateway({ apiKey: 'k', fetch: noOrigin.fetchFn }).roadDistance(
        'nikde',
        'Hlavná 1',
      ),
    ).rejects.toThrow(/origin/)
  })

  it('asks afresh every time: results are never cached (provider terms §4.6.2)', async () => {
    const answers = [origin, destination, { length: 5000 }, origin, destination, { length: 5000 }]
    const { fetchFn, calls } = fakeFetch(answers.map((body) => () => ({ body })))
    const gateway = createMapyDistanceGateway({ apiKey: 'k', fetch: fetchFn })
    await gateway.roadDistance('Májová 103', 'Hlavná 1')
    await gateway.roadDistance('Májová 103', 'Hlavná 1')
    expect(calls).toHaveLength(6)
  })

  it('suggests full addresses as name, location, preferring Slovakia (#271)', async () => {
    const { fetchFn, calls } = fakeFetch([
      () => ({
        body: { items: [destination.items[0], { name: 'Hlavná 1', location: 'Nitra, Slovensko' }] },
      }),
    ])
    const suggestions = await createMapyDistanceGateway({
      apiKey: 'k',
      fetch: fetchFn,
    }).suggestAddresses('Hlavná 1')
    expect(suggestions).toEqual(['Hlavná 1, Topoľčany, Slovensko', 'Hlavná 1, Nitra, Slovensko'])
    expect(calls[0]!.url.pathname).toBe('/v1/suggest')
    expect(calls[0]!.url.searchParams.getAll('type')).toEqual(['regional.address'])
    expect(calls[0]!.url.searchParams.getAll('preferBBox')).toHaveLength(4)
    expect(calls[0]!.headers['X-Mapy-Api-Key']).toBe('k')
  })

  it('prefers suggestions near the origin, looked up afresh (#274)', async () => {
    const { fetchFn, calls } = fakeFetch([
      () => ({ body: origin }),
      () => ({ body: { items: [] } }),
    ])
    await createMapyDistanceGateway({ apiKey: 'k', fetch: fetchFn }).suggestAddresses(
      'Májová 10',
      'Májová 103, Jacovce',
    )
    expect(calls.map((c) => c.url.pathname)).toEqual(['/v1/geocode', '/v1/suggest'])
    expect(calls[1]!.url.searchParams.getAll('preferNear')).toEqual(['18.15', '48.59'])
    expect(calls[1]!.url.searchParams.getAll('preferBBox')).toEqual([])
  })

  it('spends no call on the origin when its coordinates are known (#276)', async () => {
    const suggest = fakeFetch([() => ({ body: { items: [] } })])
    await createMapyDistanceGateway({ apiKey: 'k', fetch: suggest.fetchFn }).suggestAddresses(
      'Májová 10',
      {
        lon: 18.137,
        lat: 48.59,
      },
    )
    expect(suggest.calls.map((c) => c.url.pathname)).toEqual(['/v1/suggest'])
    expect(suggest.calls[0]!.url.searchParams.getAll('preferNear')).toEqual(['18.137', '48.59'])

    const route = fakeFetch([() => ({ body: destination }), () => ({ body: { length: 2000 } })])
    const road = await createMapyDistanceGateway({
      apiKey: 'k',
      fetch: route.fetchFn,
    }).roadDistance('Májová 103, Jacovce', 'Hlavná 1, Topoľčany', { lon: 18.137, lat: 48.59 })
    expect(road?.distanceKm).toBe(2)
    expect(route.calls.map((c) => c.url.pathname)).toEqual(['/v1/geocode', '/v1/routing/route'])
    expect(route.calls[1]!.url.searchParams.get('start')).toBe('18.137,48.59')
  })
})

describe('Mapy.com static map of the shop (D-59, D-42; #302)', () => {
  it('asks for a map with a marker at the shop, the key in the header and never in the URL', async () => {
    const calls: { url: URL; headers: Record<string, string> }[] = []
    const fetchFn = (async (input: string, init?: RequestInit) => {
      calls.push({ url: new URL(input), headers: init?.headers as Record<string, string> })
      return new Response(new Uint8Array([137, 80, 78, 71]), {
        status: 200,
        headers: { 'content-type': 'image/png' },
      })
    }) as unknown as typeof fetch
    const gateway = createMapyStaticMapGateway({ apiKey: 'secret-key', fetch: fetchFn })

    const image = await gateway.shopMap({ lon: 18.15, lat: 48.59 })

    expect(image.contentType).toBe('image/png')
    expect(image.body.byteLength).toBe(4)
    const { url, headers } = calls[0]!
    expect(url.origin + url.pathname).toBe('https://api.mapy.com/v1/static/map')
    expect(url.searchParams.get('lon')).toBe('18.15')
    expect(url.searchParams.get('lat')).toBe('48.59')
    expect(url.searchParams.get('markers')).toContain('18.15,48.59')
    expect(url.toString()).not.toContain('secret-key')
    expect(headers['X-Mapy-Api-Key']).toBe('secret-key')
  })

  it('fails on an error answer, without the key in the message', async () => {
    const fetchFn = (async () => new Response('no', { status: 403 })) as unknown as typeof fetch
    const gateway = createMapyStaticMapGateway({ apiKey: 'secret-key', fetch: fetchFn })

    await expect(gateway.shopMap({ lon: 18.15, lat: 48.59 })).rejects.toThrow(/403/)
    await expect(gateway.shopMap({ lon: 18.15, lat: 48.59 })).rejects.not.toThrow(/secret-key/)
  })
})
