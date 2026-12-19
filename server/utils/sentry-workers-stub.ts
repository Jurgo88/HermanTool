// D-96 (#369): stands in for `@sentry/nuxt` in the Cloudflare Workers build
// only (aliased in nuxt.config.ts). The Nuxt SDK's server half is Node-only;
// on Workers the D-29 cron monitors run their callback unwatched until
// `@sentry/cloudflare` is wired. No DSN is set yet (NUXT_SENTRY_DSN empty),
// so nothing that reaches Sentry today is lost. The D-41 job-run ledger,
// the first signal, is unaffected.
export function withMonitor<T>(_slug: string, callback: () => T, _config?: unknown): T {
  return callback()
}
