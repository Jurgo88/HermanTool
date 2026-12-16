// S-30 Rezervácie: the page's filter, kept in the URL so a view can be
// bookmarked and survives a reload. The server resolves the window into
// days against the Tenant's today (D-51); this only round-trips the
// Operator's choice. Unknown values fall back to the defaults rather than
// erroring — a hand-edited URL should still open the page.
export type ReservationStateView = 'pending' | 'confirmed' | 'cancelled' | 'expired'
export type ReservationListWindowView = 'upcoming' | 'current' | 'custom'

export const ALL_STATES: ReservationStateView[] = ['pending', 'confirmed', 'cancelled', 'expired']
export const DEFAULT_STATES: ReservationStateView[] = ['pending', 'confirmed']

// D-90 (#356): the keys the filter may put in the URL — a link carrying any
// of them opens Rezervácie on its Všetky tab.
export const FILTER_QUERY_KEYS = ['window', 'from', 'to', 'states', 'q'] as const

export interface ReservationListFilter {
  window: ReservationListWindowView
  from: string
  to: string
  states: ReservationStateView[]
  q: string
}

type QueryValue = string | null | undefined | (string | null)[]

const first = (value: QueryValue): string => {
  const v = Array.isArray(value) ? value[0] : value
  return typeof v === 'string' ? v : ''
}

const dayPattern = /^\d{4}-\d{2}-\d{2}$/

export function filterFromQuery(query: Record<string, QueryValue>): ReservationListFilter {
  const rawWindow = first(query.window)
  const window: ReservationListWindowView =
    rawWindow === 'current' || rawWindow === 'custom' ? rawWindow : 'upcoming'
  const from = dayPattern.test(first(query.from)) ? first(query.from) : ''
  const to = dayPattern.test(first(query.to)) ? first(query.to) : ''
  const states = first(query.states)
    .split(',')
    .filter((s): s is ReservationStateView => (ALL_STATES as string[]).includes(s))
  return {
    // A custom window without both days is not one.
    window: window === 'custom' && (!from || !to) ? 'upcoming' : window,
    from,
    to,
    states: states.length > 0 ? ALL_STATES.filter((s) => states.includes(s)) : DEFAULT_STATES,
    q: first(query.q).slice(0, 100),
  }
}

// Only what differs from the defaults goes into the URL.
export function filterToQuery(filter: ReservationListFilter): Record<string, string> {
  const query: Record<string, string> = {}
  if (filter.window !== 'upcoming') query.window = filter.window
  if (filter.window === 'custom') {
    query.from = filter.from
    query.to = filter.to
  }
  const states = ALL_STATES.filter((s) => filter.states.includes(s))
  const isDefault =
    states.length === DEFAULT_STATES.length && DEFAULT_STATES.every((s) => states.includes(s))
  if (!isDefault && states.length > 0) query.states = states.join(',')
  if (filter.q.trim()) query.q = filter.q.trim()
  return query
}
