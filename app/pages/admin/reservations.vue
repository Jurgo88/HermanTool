<script setup lang="ts">
// Rezervácie (D-90, #356; S-30 + S-29): everything about Reservations under
// one menu entry, as tabs kept in the URL — Dnes, Všetky (the S-30 list),
// Dovozy (S-29), Oneskorené and Neprevzaté. Dnes, Oneskorené and Neprevzaté
// read GET /api/admin/today, which composes the same views as S-08, the
// counter's Overdue and NoShow lists and S-32 — no second logic (FR-28:
// Overdue and NoShow are derived, worded and badged, never colour alone).
// Read-only: every row links to where the work is done.
import { sk } from '~/i18n/sk'
import { getErrorCode } from '~/utils/error-code'
import {
  formatClockTime,
  formatCount,
  formatDay,
  formatLateMinutes,
  formatRentalPeriod,
} from '~/utils/format'
import { phoneHref } from '~/utils/phone'
import { FILTER_QUERY_KEYS } from '~/utils/reservation-list-filter'

definePageMeta({ layout: 'admin' })

interface PeriodView {
  startDay: string
  endDay: string
  startMinute?: number
  endMinute?: number
}

interface OverdueView {
  reservationId: number
  assetId: number
  assetTypeName: string
  customerName: string
  customerPhone: string | null
  period: PeriodView
  daysOverdue: number
  lateMinutes: number | null
  shortfallDay: string | null
}

interface NoShowView {
  reservationId: number
  assetTypeName: string
  customerName: string
  customerPhone: string | null
  period: PeriodView
  // D-92: on site and nothing paid — „Zrušiť – neprišiel“ is offered.
  canCancel: boolean
}

interface PlanRowView {
  key: string
  kind: 'pickup' | 'return' | 'delivery' | 'collection'
  time: string | null
  subject: string
  customerName: string | null
  note: 'viaDelivery' | 'viaCollection' | 'needsCall' | 'needsPrice' | 'feeToAttest' | null
}

interface TodayView {
  plan: PlanRowView[]
  overdue: OverdueView[]
  noShows: NoShowView[]
  deliveries: unknown[]
}

const TABS = ['today', 'all', 'deliveries', 'overdue', 'noShows'] as const
type Tab = (typeof TABS)[number]

const route = useRoute()
const router = useRouter()
const requestFetch = useRequestFetch()
const handleAuthError = useOperatorAuthError()

// A link with an S-30 filter but no tab (older bookmarks) opens Všetky.
const tab = computed<Tab>(() => {
  const value = route.query.tab as Tab
  if (TABS.includes(value)) return value
  return FILTER_QUERY_KEYS.some((key) => route.query[key] !== undefined) ? 'all' : 'today'
})

const day = ref<TodayView | null>(null)
const errorCode = ref<string | null>(null)

async function load() {
  try {
    day.value = await requestFetch<TodayView>('/api/admin/today')
    errorCode.value = null
  } catch (err: unknown) {
    if ((await handleAuthError(err)) !== 'unhandled') return
    errorCode.value = getErrorCode(err) ?? 'UNKNOWN'
  }
}

await load()

function onVisibilityChange() {
  if (document.visibilityState === 'visible') load()
}
onMounted(() => document.addEventListener('visibilitychange', onVisibilityChange))
onBeforeUnmount(() => document.removeEventListener('visibilitychange', onVisibilityChange))

const counts = computed<Record<Tab, number | null>>(() => ({
  today: day.value?.plan.length ?? null,
  all: null,
  deliveries: day.value?.deliveries.length ?? null,
  overdue: day.value?.overdue.length ?? null,
  noShows: day.value?.noShows.length ?? null,
}))

function tabId(value: Tab) {
  return `reservations-tab-${value}`
}

async function setTab(next: Tab, moveFocus = false) {
  // Leaving Všetky drops its filter from the URL; it comes back as set.
  await router.replace({ query: next === 'all' ? { ...route.query, tab: next } : { tab: next } })
  if (moveFocus) {
    await nextTick()
    document.getElementById(tabId(next))?.focus()
  }
}

function onTabKeydown(event: KeyboardEvent) {
  const index = TABS.indexOf(tab.value)
  const next =
    event.key === 'ArrowRight'
      ? TABS[(index + 1) % TABS.length]
      : event.key === 'ArrowLeft'
        ? TABS[(index - 1 + TABS.length) % TABS.length]
        : event.key === 'Home'
          ? TABS[0]
          : event.key === 'End'
            ? TABS[TABS.length - 1]
            : undefined
  if (next) {
    event.preventDefault()
    void setTab(next, true)
  }
}

function tabLabel(value: Tab): string {
  const count = counts.value[value]
  return count === null || count === 0
    ? sk.adminReservations.tabs[value]
    : sk.adminReservations.tabCount
        .replace('{label}', sk.adminReservations.tabs[value])
        .replace('{count}', String(count))
}

// One table for Dnes, Oneskorené and Neprevzaté (D-91): when, who, what,
// the state in words on a pill, and where the work is done. Everything is
// formatted here from what the server sent; nothing is computed.
interface TableRow {
  key: string
  when: string
  customer: string
  subject: string
  state: string
  tone: 'ok' | 'info' | 'neutral' | 'warn' | 'danger'
  phone: string | null
  action: string
  to: string | null
  // D-92: a NoShow row resolves in C-36 instead of linking away.
  resolve?: NoShowView
}

function planRow(row: PlanRowView): TableRow {
  const kind = sk.adminOverview.planKinds[row.kind]
  const tone =
    row.note === 'needsCall'
      ? 'warn'
      : row.note === 'needsPrice' || row.note === 'feeToAttest'
        ? 'danger'
        : row.kind === 'return' || row.kind === 'collection'
          ? 'ok'
          : 'info'
  const action =
    row.kind === 'pickup'
      ? { action: sk.adminReservations.handOutAction, to: '/admin/counter' }
      : row.kind === 'return'
        ? { action: sk.adminReservations.takeBackAction, to: '/admin/counter' }
        : { action: sk.adminReservations.detailAction, to: '/admin/reservations?tab=deliveries' }
  return {
    key: row.key,
    when: row.time ? formatClockTime(row.time) : sk.adminOverview.allDay,
    customer: row.customerName ?? '',
    subject: row.subject,
    state: row.note ? `${kind} · ${sk.adminToday[row.note]}` : kind,
    tone,
    phone: null,
    ...action,
  }
}

function overdueState(entry: OverdueView): string {
  return entry.lateMinutes !== null
    ? sk.adminToday.lateBy.replace('{time}', formatLateMinutes(entry.lateMinutes))
    : formatCount(entry.daysOverdue, sk.adminToday.daysOverdue)
}

// D-92: the NoShow being resolved; the list is read again once the server
// confirmed, never trimmed on a guess.
const resolving = ref<NoShowView | null>(null)
async function onResolved() {
  resolving.value = null
  await load()
}

const rows = computed<TableRow[]>(() => {
  if (!day.value) return []
  if (tab.value === 'today') return day.value.plan.map(planRow)
  if (tab.value === 'overdue') {
    return day.value.overdue.map((entry) => ({
      key: `overdue-${entry.reservationId}`,
      when: formatRentalPeriod(entry.period),
      customer: entry.customerName,
      subject: entry.assetTypeName,
      state: entry.shortfallDay
        ? `${overdueState(entry)} · ${sk.adminToday.shortfallFrom.replace('{day}', formatDay(entry.shortfallDay))}`
        : overdueState(entry),
      tone: 'danger' as const,
      phone: entry.customerPhone,
      action: sk.adminToday.openAssetAction,
      to: `/admin/counter/assets/${entry.assetId}`,
    }))
  }
  if (tab.value === 'noShows') {
    return day.value.noShows.map((entry) => ({
      key: `noshow-${entry.reservationId}`,
      when: formatRentalPeriod(entry.period),
      customer: entry.customerName,
      subject: entry.assetTypeName,
      state: sk.adminOverview.noShowPill,
      tone: 'warn' as const,
      phone: entry.customerPhone,
      action: sk.adminReservations.resolveAction,
      to: null,
      resolve: entry,
    }))
  }
  return []
})
</script>

<template>
  <div class="reservations-page">
    <h1 class="reservations-page__title">{{ sk.adminReservations.title }}</h1>

    <div
      class="reservations-page__tabs"
      role="tablist"
      :aria-label="sk.adminReservations.tabsLabel"
    >
      <button
        v-for="value in TABS"
        :id="tabId(value)"
        :key="value"
        type="button"
        role="tab"
        class="reservations-page__tab"
        :aria-controls="`${tabId(value)}-panel`"
        :aria-selected="tab === value"
        :tabindex="tab === value ? 0 : -1"
        @click="setTab(value)"
        @keydown="onTabKeydown"
      >
        {{ sk.adminReservations.tabs[value] }}
        <StatusPill
          v-if="counts[value]"
          :tone="value === 'overdue' ? 'danger' : value === 'noShows' ? 'warn' : 'neutral'"
          :solid="value === 'overdue' || value === 'noShows'"
          class="reservations-page__count"
          :aria-label="tabLabel(value)"
          >{{ counts[value] }}</StatusPill
        >
      </button>
    </div>

    <AppAlert v-if="errorCode" :code="errorCode" />

    <section
      :id="`${tabId(tab)}-panel`"
      class="reservations-page__panel"
      role="tabpanel"
      :aria-labelledby="tabId(tab)"
    >
      <p class="reservations-page__hint">{{ sk.adminReservations.tabHints[tab] }}</p>

      <!-- Dnes, Oneskorené, Neprevzaté: one table, as the design (D-91). -->
      <template v-if="(tab === 'today' || tab === 'overdue' || tab === 'noShows') && day">
        <EmptyState v-if="rows.length === 0" :message="sk.adminReservations.emptyHints[tab]" />
        <AppTable v-else class="reservations-page__card">
          <thead>
            <tr>
              <th scope="col">{{ sk.adminReservations.columns.when }}</th>
              <th scope="col">{{ sk.adminReservations.columns.customer }}</th>
              <th scope="col">{{ sk.adminReservations.columns.tool }}</th>
              <th scope="col">{{ sk.adminReservations.columns.state }}</th>
              <th scope="col">
                <span class="reservations-page__visually-hidden">{{
                  sk.adminReservations.actionColumn
                }}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in rows" :key="row.key">
              <td class="reservations-page__time">{{ row.when }}</td>
              <td class="reservations-page__customer">
                {{ row.customer }}
                <span v-if="row.phone" class="reservations-page__phone">{{ row.phone }}</span>
              </td>
              <td class="reservations-page__subject">{{ row.subject }}</td>
              <td class="reservations-page__state">
                <StatusPill :tone="row.tone">{{ row.state }}</StatusPill>
              </td>
              <td class="reservations-page__action-cell">
                <span class="reservations-page__row-actions">
                  <RowAction
                    v-if="row.phone"
                    :href="phoneHref(row.phone)"
                    icon="phone"
                    :aria-label="sk.adminCounter.callCustomerAction.replace('{phone}', row.phone)"
                    >{{ sk.adminReservations.callAction }}</RowAction
                  >
                  <RowAction v-if="row.resolve" tone="primary" @click="resolving = row.resolve">{{
                    row.action
                  }}</RowAction>
                  <RowAction v-else-if="row.to" :to="row.to" tone="primary">{{
                    row.action
                  }}</RowAction>
                </span>
              </td>
            </tr>
          </tbody>
        </AppTable>
      </template>

      <AdminReservationList v-else-if="tab === 'all'" />

      <AdminDeliverySchedule v-else-if="tab === 'deliveries'" />
    </section>

    <NoShowResolveDialog :target="resolving" @close="resolving = null" @resolved="onResolved" />
  </div>
</template>

<style scoped>
.reservations-page {
  box-sizing: border-box;
  max-width: var(--ht-admin-page-width);
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: var(--ht-space-4);
  padding: var(--ht-space-5) var(--ht-space-4) var(--ht-space-7);
}

/* The day tables sit on a card, like every other list. */
.reservations-page__card {
  border: var(--ht-line-width) solid var(--ht-line);
  border-radius: var(--ht-radius-card);
  background: var(--ht-surface);
  overflow: hidden;
}

.reservations-page__title {
  margin: 0;
  font-size: var(--ht-text-6);
  font-weight: 600;
}

.reservations-page__tabs {
  display: flex;
  gap: var(--ht-space-2);
  overflow-x: auto;
  scrollbar-width: none;
  /* Room for the focus ring inside the scrolling row. */
  padding: var(--ht-focus-ring-offset) var(--ht-focus-ring-width);
  margin: 0 calc(-1 * var(--ht-focus-ring-width));
}

.reservations-page__tab {
  flex: none;
  white-space: nowrap;
  display: inline-flex;
  align-items: center;
  gap: var(--ht-space-2);
  min-height: var(--ht-hit-min);
  padding: 0 var(--ht-space-4);
  /* D-92 (owner review): each tab is a whole, bordered control. */
  border: var(--ht-line-width) solid var(--ht-line);
  border-radius: var(--ht-radius-card);
  background: var(--ht-surface);
  color: var(--ht-ink-muted);
  font: inherit;
  font-weight: 600;
  cursor: pointer;
  transition:
    background-color var(--ht-motion),
    border-color var(--ht-motion);
}

.reservations-page__tab:hover {
  border-color: var(--ht-line-strong);
  color: var(--ht-ink);
}

.reservations-page__tab[aria-selected='true'] {
  border-color: var(--ht-brand);
  background: var(--ht-brand-tint);
  color: var(--ht-brand);
}

.reservations-page__tab:focus-visible {
  outline: var(--ht-focus-ring-width) solid var(--ht-signal-deep);
  outline-offset: var(--ht-focus-ring-offset);
}

/* Counts on the tabs: filled for Oneskorené and Neprevzaté (D-91), the
 * number spoken with its tab's name for a reader. */
.reservations-page__count {
  min-width: 1.5em;
  justify-content: center;
}

.reservations-page__panel {
  display: flex;
  flex-direction: column;
  gap: var(--ht-space-4);
}

.reservations-page__hint {
  margin: 0;
  color: var(--ht-ink-muted);
}

.reservations-page__time {
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}

.reservations-page__action-cell {
  text-align: right;
}

.reservations-page__row-actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--ht-space-3);
}

.reservations-page__customer {
  font-weight: 500;
}

.reservations-page__phone {
  display: block;
  color: var(--ht-ink-muted);
  font-size: var(--ht-text-1);
  font-weight: 400;
}

/* Phone: each row a compact block — when on the left, the rest beside it. */
@media (max-width: 720px) {
  .reservations-page__card :deep(thead) {
    display: none;
  }

  .reservations-page__card :deep(tbody tr) {
    display: grid;
    grid-template-columns: 4.5rem minmax(0, 1fr);
    column-gap: var(--ht-space-3);
    row-gap: var(--ht-space-1);
    padding: var(--ht-space-3) 0;
    border-top: var(--ht-line-width) solid var(--ht-line);
  }

  .reservations-page__card :deep(tbody td) {
    grid-column: 2;
    padding: 0;
    border: 0;
    text-align: left;
  }

  .reservations-page__card :deep(tbody td.reservations-page__time) {
    grid-column: 1;
    grid-row: 1 / span 4;
    font-weight: 600;
    white-space: normal;
  }

  .reservations-page__subject {
    font-weight: 600;
  }
}

.reservations-page__visually-hidden {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}
</style>
