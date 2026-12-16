// S-23 (#312, #315, #317): what the admin chrome shares between the top
// bar (C-20, below 1280 px) and the sidebar (C-31, from 1280 px) — the
// sections in order of use, the signed-in Operator, the attention counts
// and logout — so the two never disagree and nothing is fetched twice.
import { sk } from '~/i18n/sk'

export interface AdminLink {
  to: string
  label: string
  // S-31 (D-79): '/admin' must match exactly, or it is active everywhere.
  exact?: boolean
}

// Order of use, not order of build (S-23).
export const ADMIN_PRIMARY_LINKS: AdminLink[] = [
  // S-32 (D-89, #355): Prehľad, the admin's home.
  { to: '/admin', label: sk.operatorBar.overviewLink, exact: true },
  { to: '/admin/reservations', label: sk.operatorBar.reservationsLink },
  // D-88 (#353): the AssetTypes and their units, one section.
  { to: '/admin/naradie', label: sk.operatorBar.naradieLink },
  { to: '/admin/statistics', label: sk.operatorBar.statisticsLink },
]

// Low-frequency Tenant set-up: behind the name in the bar, the last group
// of the sidebar.
export const ADMIN_OPERATIONS_LINKS: AdminLink[] = [
  { to: '/admin/settings', label: sk.operatorBar.settingsLink },
  { to: '/admin/status', label: sk.operatorBar.statusLink },
]

export const ADMIN_PIN_LINK: AdminLink = { to: '/admin/pin', label: sk.operatorBar.pinLink }

// The signed-in Operator's display name, set by OperatorBar's load (it
// renders first in the admin layout, so the sidebar reads it already set).
export function useOperatorMe() {
  const displayName = useState<string | null>('operator-display-name', () => null)
  const initials = computed(() =>
    (displayName.value ?? '')
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((word) => word.charAt(0).toUpperCase())
      .join(''),
  )
  return { displayName, initials }
}

// --- #315: where work is waiting. A hint, not a gate: fetched in the
// browser after the page is up; a failed fetch simply shows nothing.
export interface AdminAttention {
  counter: { pickups: number; returns: number; overdue: number }
  delivery: { unpriced: number; feeToAttest: number; toCall: number }
  systemNeedsAttention: boolean
}

const ATTENTION_MIN_INTERVAL_MS = 10_000

export function useAdminAttention() {
  const attention = useState<AdminAttention | null>('admin-attention', () => null)
  const fetchedAt = useState<number>('admin-attention-fetched-at', () => 0)

  async function load(force = false) {
    if (!force && Date.now() - fetchedAt.value < ATTENTION_MIN_INTERVAL_MS) return
    fetchedAt.value = Date.now()
    try {
      attention.value = await $fetch<AdminAttention>('/api/admin/attention')
    } catch {
      attention.value = null
    }
  }

  const counterToday = computed(() =>
    attention.value ? attention.value.counter.pickups + attention.value.counter.returns : 0,
  )
  const counterOverdue = computed(() => attention.value?.counter.overdue ?? 0)
  const deliveryWaiting = computed(() =>
    attention.value
      ? attention.value.delivery.unpriced +
        attention.value.delivery.feeToAttest +
        attention.value.delivery.toCall
      : 0,
  )
  const systemProblem = computed(() => attention.value?.systemNeedsAttention === true)

  function linkCount(to: string): number {
    // D-90 (#356): Delivery work waits under Rezervácie, its Dovozy tab.
    return to === '/admin/reservations' ? deliveryWaiting.value : 0
  }

  function linkLabel(link: AdminLink): string | undefined {
    const count = linkCount(link.to)
    return count > 0
      ? withCounts(link.label, [sk.operatorBar.attention.waiting.replace('{count}', String(count))])
      : undefined
  }

  const counterLinkLabel = computed(() =>
    withCounts(sk.operatorBar.counterLink, [
      counterToday.value > 0 &&
        sk.operatorBar.attention.counterToday.replace('{count}', String(counterToday.value)),
      counterOverdue.value > 0 &&
        sk.operatorBar.attention.counterOverdue.replace('{count}', String(counterOverdue.value)),
    ]),
  )

  return {
    load,
    counterToday,
    counterOverdue,
    deliveryWaiting,
    systemProblem,
    linkCount,
    linkLabel,
    counterLinkLabel,
  }
}

export function badgeText(count: number): string {
  return count > 9 ? sk.operatorBar.attention.overflow : String(count)
}

export function withCounts(label: string, parts: (string | false)[]): string {
  return [label, ...parts.filter((part): part is string => Boolean(part))].join(', ')
}

export function useOperatorLogout() {
  const nuxtApp = useNuxtApp()
  const loggingOut = useState<boolean>('operator-logging-out', () => false)
  async function logout() {
    loggingOut.value = true
    try {
      await $fetch('/api/auth/logout', { method: 'POST' })
    } finally {
      await nuxtApp.runWithContext(() => navigateTo('/login'))
    }
  }
  return { loggingOut, logout }
}
