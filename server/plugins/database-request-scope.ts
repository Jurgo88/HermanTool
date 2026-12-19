import type postgres from 'postgres'
import { useEvent } from 'nitropack/runtime'
import { createDatabaseClient, setRequestScopedDatabaseClient } from '../utils/db'

// D-96 (#369): request-scoped database client on Cloudflare Workers.
//
// A Worker may not reuse a socket opened by another request, so the D-39
// module-scope client cannot carry over to Workers. One client per request
// instead, kept on the event so every *-deps.ts factory in that request
// shares it (D-39's "one request, one connection" still holds), and ended
// after the response. Hyperdrive (the HYPERDRIVE binding, wrangler.jsonc)
// pools the real Postgres connections at Cloudflare's edge, which is what
// keeping postgres.js's pool alive used to buy on Netlify.
//
// Outside Workers this plugin does nothing and db.ts keeps D-39's client.

interface HyperdriveBinding {
  connectionString: string
}

interface CloudflareContext {
  env?: { HYPERDRIVE?: HyperdriveBinding }
  context?: { waitUntil(promise: Promise<unknown>): void }
}

interface RequestScopedContext {
  cloudflare?: CloudflareContext
  requestDatabaseClient?: postgres.Sql
}

function isCloudflareWorkers(): boolean {
  return typeof navigator !== 'undefined' && navigator.userAgent === 'Cloudflare-Workers'
}

export default defineNitroPlugin((nitroApp) => {
  if (!isCloudflareWorkers()) return

  setRequestScopedDatabaseClient((databaseUrl) => {
    const context = useEvent().context as RequestScopedContext
    if (!context.requestDatabaseClient) {
      // Hyperdrive's connection string when the binding exists; the
      // configured NUXT_DATABASE_URL otherwise (e.g. before Hyperdrive is set up).
      const url = context.cloudflare?.env?.HYPERDRIVE?.connectionString ?? databaseUrl
      context.requestDatabaseClient = createDatabaseClient(url)
    }
    return context.requestDatabaseClient
  })

  nitroApp.hooks.hook('afterResponse', (event) => {
    const context = event.context as RequestScopedContext
    const client = context.requestDatabaseClient
    if (!client) return
    context.requestDatabaseClient = undefined
    const ending = client.end({ timeout: 5 }).catch(() => {})
    context.cloudflare?.context?.waitUntil(ending)
  })
})
