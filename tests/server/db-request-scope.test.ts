import type postgres from 'postgres'
import { afterEach, describe, expect, it } from 'vitest'
import { getSharedDatabaseClient, setRequestScopedDatabaseClient } from '../../server/utils/db'

// D-96 (#369): on Workers, server/plugins/database-request-scope.ts
// registers a resolver and every *-deps.ts factory goes through it; without
// one (Node), D-39's module-scope client is kept.
describe('getSharedDatabaseClient', () => {
  afterEach(() => setRequestScopedDatabaseClient(null))

  it('keeps one module-scope client when no request scope is registered (D-39)', () => {
    const first = getSharedDatabaseClient('postgres://example')
    const second = getSharedDatabaseClient('postgres://example')

    expect(second).toBe(first)
  })

  it('asks the registered request scope for the client, with the configured URL', () => {
    const fake = {} as postgres.Sql
    const urls: string[] = []
    setRequestScopedDatabaseClient((url) => {
      urls.push(url)
      return fake
    })

    expect(getSharedDatabaseClient('postgres://configured')).toBe(fake)
    expect(urls).toEqual(['postgres://configured'])
  })
})
