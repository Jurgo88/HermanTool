// D-74 (#271): a best-effort limit on address suggestions per visitor, so
// one browser (or a script) cannot spend the Tenant's Mapy.com credits.
// In memory, per server instance: it resets on a cold start and is not
// shared between instances, which is enough to blunt abuse at pilot scale.
// Only a SHA-256 of the IP is held, for at most one window.
import { createHash } from 'node:crypto'

export const SUGGEST_WINDOW_MS = 10 * 60 * 1000
export const SUGGEST_MAX_PER_WINDOW = 120

export function createSuggestLimiter(options: { windowMs?: number; max?: number } = {}) {
  const windowMs = options.windowMs ?? SUGGEST_WINDOW_MS
  const max = options.max ?? SUGGEST_MAX_PER_WINDOW
  const windows = new Map<string, { startedAt: number; count: number }>()

  return {
    // True when this visitor may ask once more now; counts the request.
    allow(ip: string, now = Date.now()): boolean {
      const key = createHash('sha256').update(ip).digest('hex')
      for (const [k, w] of windows) if (now - w.startedAt >= windowMs) windows.delete(k)
      const current = windows.get(key)
      if (!current) {
        windows.set(key, { startedAt: now, count: 1 })
        return true
      }
      if (current.count >= max) return false
      current.count++
      return true
    },
  }
}
