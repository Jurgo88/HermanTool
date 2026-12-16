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

// Dnes: what each row asks of the Operator, and where.
function planAction(row: PlanRowView): { label: string; to: string } {
  if (row.kind === 'pickup') return { label: sk.adminReservations.handOutAction, to: '/admin/counter' }
  if (row.kind === 'return') return { label: sk.adminReservations.takeBackAction, to: '/admin/counter' }
  return { label: sk.adminReservations.detailAction, to: '/admin/reservations?tab=deliveries' }
}

function overdueMeta(entry: OverdueView): string {
  const late =
    entry.lateMinutes !== null
      ? sk.adminToday.lateBy.replace('{time}', formatLateMinutes(entry.lateMinutes))
      : formatCount(entry.daysOverdue, sk.adminToday.daysOverdue)
  const shortfall = entry.shortfallDay
    ? ` · ${sk.adminToday.shortfallFrom.replace('{day}', formatDay(entry.shortfallDay))}`
    : ''
  return `${formatRentalPeriod(entry.period)} · ${late}${shortfall}`
}
</script>

<template>
  <div class="reservations-page">
    <h1 class="reservations-page__title">{{ sk.adminReservations.title }}</h1>

    <div class="reservations-page__tabs" role="tablist" :aria-label="sk.adminReservations.tabsLabel">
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
        <span
          v-if="counts[value]"
          class="reservations-page__count"
          :class="{
            'reservations-page__count--overdue': value === 'overdue',
            'reservations-page__count--noshow': value === 'noShows',
          }"
          :aria-label="tabLabel(value)"
          >{{ counts[value] }}</span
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

      <!-- Dnes: pickups, returns and legs, in the server's order. -->
      <template v-if="tab === 'today' && day">
        <p v-if="day.plan.length === 0" class="reservations-page__hint">
          {{ sk.adminToday.nothingWaiting }}
        </p>
        <AppTable v-else>
          <thead>
            <tr>
              <th scope="col">{{ sk.adminOverview.planColumns.time }}</th>
              <th scope="col">{{ sk.adminOverview.planColumns.kind }}</th>
              <th scope="col">{{ sk.adminOverview.planColumns.subject }}</th>
              <th scope="col">{{ sk.adminOverview.planColumns.customer }}</th>
              <th scope="col">{{ sk.adminOverview.planColumns.note }}</th>
              <th scope="col">
                <span class="reservations-page__visually-hidden">{{
                  sk.adminReservations.actionColumn
                }}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in day.plan" :key="row.key">
              <td class="reservations-page__time">
                {{ row.time ? formatClockTime(row.time) : sk.adminOverview.allDay }}
              </td>
              <td>{{ sk.adminOverview.planKinds[row.kind] }}</td>
              <td>{{ row.subject }}</td>
              <td>{{ row.customerName ?? '' }}</td>
              <td>
                <DerivedBadge
                  v-if="
                    row.note === 'needsCall' ||
                    row.note === 'needsPrice' ||
                    row.note === 'feeToAttest'
                  "
                  :tone="row.note === 'needsCall' ? 'noshow' : 'overdue'"
                >
                  {{ sk.adminToday[row.note] }}
                </DerivedBadge>
                <template v-else-if="row.note">{{ sk.adminToday[row.note] }}</template>
              </td>
              <td class="reservations-page__action-cell">
                <NuxtLink :to="planAction(row).to" class="reservations-page__action">{{
                  planAction(row).label
                }}</NuxtLink>
              </td>
            </tr>
          </tbody>
        </AppTable>
      </template>

      <AdminReservationList v-else-if="tab === 'all'" />

      <AdminDeliverySchedule v-else-if="tab === 'deliveries'" />

      <!-- Oneskorené: derived Overdue (FR-28), ranked shortfall first (FR-29). -->
      <template v-else-if="tab === 'overdue' && day">
        <EmptyState v-if="day.overdue.length === 0" :message="sk.adminReservations.overdueEmpty" />
        <ul v-else class="reservations-page__rows">
          <li v-for="entry in day.overdue" :key="entry.reservationId" class="reservations-page__row">
            <div class="reservations-page__row-main">
              <p class="reservations-page__row-title">
                <DerivedBadge>{{ sk.adminToday.overdueBadge }}</DerivedBadge>
                {{ entry.assetTypeName }} — {{ entry.customerName }}
              </p>
              <p class="reservations-page__row-meta">{{ overdueMeta(entry) }}</p>
            </div>
            <span class="reservations-page__row-actions">
              <a
                v-if="entry.customerPhone"
                :href="phoneHref(entry.customerPhone)"
                class="reservations-page__action"
              >
                {{ sk.adminCounter.callCustomerAction.replace('{phone}', entry.customerPhone) }}
              </a>
              <NuxtLink
                :to="`/admin/counter/assets/${entry.assetId}`"
                class="reservations-page__action"
                >{{ sk.adminToday.openAssetAction }}</NuxtLink
              >
            </span>
          </li>
        </ul>
      </template>

      <!-- Neprevzaté: derived NoShow (D-17) — nothing is released; no cancel (OQ #1). -->
      <template v-else-if="tab === 'noShows' && day">
        <EmptyState v-if="day.noShows.length === 0" :message="sk.adminReservations.noShowsEmpty" />
        <ul v-else class="reservations-page__rows">
          <li v-for="entry in day.noShows" :key="entry.reservationId" class="reservations-page__row">
            <div class="reservations-page__row-main">
              <p class="reservations-page__row-title">
                <DerivedBadge tone="noshow">{{ sk.adminToday.noShowBadge }}</DerivedBadge>
                {{ entry.assetTypeName }} — {{ entry.customerName }}
              </p>
              <p class="reservations-page__row-meta">{{ formatRentalPeriod(entry.period) }}</p>
            </div>
            <span class="reservations-page__row-actions">
              <a
                v-if="entry.customerPhone"
                :href="phoneHref(entry.customerPhone)"
                class="reservations-page__action"
              >
                {{ sk.adminCounter.callCustomerAction.replace('{phone}', entry.customerPhone) }}
              </a>
              <NuxtLink to="/admin/counter/no-shows" class="reservations-page__action">{{
                sk.adminReservations.toCounterNoShows
              }}</NuxtLink>
            </span>
          </li>
        </ul>
      </template>
    </section>
  </div>
</template>

<style scoped>
.reservations-page {
  display: flex;
  flex-direction: column;
  gap: var(--ht-space-4);
  padding: var(--ht-space-5) var(--ht-space-4);
}

.reservations-page__title {
  margin: 0;
  font-size: var(--ht-text-5);
}

.reservations-page__tabs {
  display: flex;
  flex-wrap: wrap;
  gap: var(--ht-space-1);
  border-bottom: var(--ht-line-width) solid var(--ht-line);
}

.reservations-page__tab {
  display: inline-flex;
  align-items: center;
  gap: var(--ht-space-2);
  min-height: var(--ht-hit-min);
  padding: 0 var(--ht-space-4);
  border: 0;
  border-bottom: 3px solid transparent;
  margin-bottom: calc(-1 * var(--ht-line-width));
  background: none;
  color: var(--ht-ink-muted);
  font: inherit;
  font-weight: 600;
  cursor: pointer;
}

.reservations-page__tab[aria-selected='true'] {
  color: var(--ht-ink);
  border-bottom-color: var(--ht-brand);
}

.reservations-page__tab:focus-visible,
.reservations-page__action:focus-visible {
  outline: var(--ht-focus-ring-width) solid var(--ht-signal-deep);
  outline-offset: var(--ht-focus-ring-offset);
}

/* Derived counts: dashed outline (C-08), the number in words for a reader. */
.reservations-page__count {
  min-width: 1.5em;
  padding: 0 var(--ht-space-1);
  border: var(--ht-line-width) solid var(--ht-line);
  border-radius: var(--ht-radius-plate);
  font-family: var(--ht-font-condensed);
  font-size: var(--ht-text-1);
  text-align: center;
}

.reservations-page__count--overdue {
  border: var(--ht-line-width) dashed var(--ht-derived-overdue);
  color: var(--ht-derived-overdue);
}

.reservations-page__count--noshow {
  border: var(--ht-line-width) dashed var(--ht-derived-noshow);
  color: var(--ht-derived-noshow);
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

.reservations-page__action {
  display: inline-flex;
  align-items: center;
  min-height: var(--ht-hit-min);
  padding: 0 var(--ht-space-3);
  border: var(--ht-line-width) solid var(--ht-line);
  border-radius: var(--ht-radius-card);
  color: var(--ht-ink);
  font-weight: 600;
  text-decoration: none;
  white-space: nowrap;
}

.reservations-page__rows {
  margin: 0;
  padding: 0;
  list-style: none;
  background: var(--ht-surface);
  border: var(--ht-line-width) solid var(--ht-line);
  border-radius: var(--ht-radius-card);
}

.reservations-page__row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--ht-space-2) var(--ht-space-4);
  padding: var(--ht-space-3) var(--ht-space-4);
  border-top: var(--ht-line-width) solid var(--ht-line);
}

.reservations-page__row:first-child {
  border-top: 0;
}

.reservations-page__row-main {
  flex: 1 1 24rem;
  min-width: 0;
}

.reservations-page__row-title,
.reservations-page__row-meta {
  margin: 0;
}

.reservations-page__row-title {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--ht-space-2);
  font-weight: 600;
}

.reservations-page__row-meta {
  color: var(--ht-ink-muted);
  font-size: var(--ht-text-2);
}

.reservations-page__row-actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--ht-space-3);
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
