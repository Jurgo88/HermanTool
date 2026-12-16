<script setup lang="ts">
// S-32 Prehľad (D-89, #355; replaces S-31 Dnes, D-79, #316): the admin's
// home. A greeting and the day; three tiles for today's pickups, returns and
// Delivery legs; "Treba vyriešiť", which lists only what applies — a failing
// job, published tools without a unit (D-87, D-88), units waiting for their
// label (W9), Overdue and NoShow (FR-28, derived) — or says all is well; and
// "Dnešný plán", today's work in time order. Read-only: every row links to
// the screen where the work is done. Every list, figure, day and time comes
// from GET /api/admin/today (D-51); the page only formats.
import { sk } from '~/i18n/sk'
import { getErrorCode } from '~/utils/error-code'
import {
  formatClockTime,
  formatCount,
  formatDay,
  formatLateMinutes,
  formatRentalPeriod,
  formatWeekdayDay,
} from '~/utils/format'
import { phoneHref } from '~/utils/phone'

definePageMeta({ layout: 'admin' })

interface PeriodView {
  startDay: string
  endDay: string
  startMinute?: number
  endMinute?: number
}

interface PersonView {
  assetTypeName: string
  customerName: string
  customerPhone: string | null
}

interface DayEntryView extends PersonView {
  reservationId: number
  period: PeriodView
  viaDelivery: boolean
}

interface OverdueView extends PersonView {
  reservationId: number
  assetId: number
  period: PeriodView
  daysOverdue: number
  lateMinutes: number | null
  shortfallDay: string | null
}

interface NoShowView extends PersonView {
  reservationId: number
  period: PeriodView
  canCancel: boolean
}

interface LegView {
  deliveryId: number
  leg: 'delivery' | 'collection'
  effectiveTime: string | null
  phoneConfirmed: boolean
  timeWindow: 'morning' | 'afternoon'
  address: string
  municipality: string | null
  customerName: string | null
  needsPrice: boolean
  needsCall: boolean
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
  today: string
  tomorrow: string
  partOfDay: 'morning' | 'day' | 'evening'
  catalog: { poolEmptyCount: number; poolEmptySample: string[]; toLabelCount: number }
  plan: PlanRowView[]
  alerts: {
    failingJobs: (keyof typeof sk.adminStatus.jobNames)[]
    backupNeverRan: boolean
    erasureStale: boolean
  }
  overdue: OverdueView[]
  pickups: DayEntryView[]
  returns: DayEntryView[]
  noShows: NoShowView[]
  deliveries: LegView[]
  tomorrowPickups: DayEntryView[]
  tomorrowDeliveries: LegView[]
}

const requestFetch = useRequestFetch()
const handleAuthError = useOperatorAuthError()
const { displayName } = useOperatorMe()

const day = ref<TodayView | null>(null)
const status = ref<'loading' | 'loaded' | 'error'>('loading')
const errorCode = ref<string | null>(null)

async function load() {
  try {
    day.value = await requestFetch<TodayView>('/api/admin/today')
    status.value = 'loaded'
    errorCode.value = null
  } catch (err: unknown) {
    if ((await handleAuthError(err)) !== 'unhandled') return
    errorCode.value = getErrorCode(err) ?? 'UNKNOWN'
    status.value = 'error'
  }
}

await load()

// Back to a tab left open since the morning: the day may have moved on.
function onVisibilityChange() {
  if (document.visibilityState === 'visible') load()
}
onMounted(() => document.addEventListener('visibilitychange', onVisibilityChange))
onBeforeUnmount(() => document.removeEventListener('visibilitychange', onVisibilityChange))

const greeting = computed(() => {
  if (!day.value) return sk.adminOverview.title
  const firstName = (displayName.value ?? '').trim().split(/\s+/)[0]
  const words = sk.adminOverview.greeting[day.value.partOfDay]
  return firstName ? `${words}, ${firstName}` : words
})

const alertLines = computed(() => {
  const alerts = day.value?.alerts
  if (!alerts) return []
  return [
    ...(alerts.erasureStale ? [sk.adminToday.alertErasureStale] : []),
    ...(alerts.backupNeverRan ? [sk.adminToday.alertBackupNeverRan] : []),
    ...alerts.failingJobs.map((job) =>
      sk.adminToday.alertFailingJob.replace('{job}', sk.adminStatus.jobNames[job]),
    ),
  ]
})

// How many things "Treba vyriešiť" holds — its badge, and the all-well line.
const todoCount = computed(() => {
  if (!day.value) return 0
  return (
    alertLines.value.length +
    (day.value.catalog.poolEmptyCount > 0 ? 1 : 0) +
    (day.value.catalog.toLabelCount > 0 ? 1 : 0) +
    day.value.overdue.length +
    day.value.noShows.length
  )
})

const poolEmptyText = computed(() => {
  const catalog = day.value?.catalog
  if (!catalog) return ''
  const more = catalog.poolEmptyCount > catalog.poolEmptySample.length ? '…' : ''
  return sk.adminOverview.poolEmptyHint.replace(
    '{names}',
    catalog.poolEmptySample.join(', ') + more,
  )
})

// D-92: the NoShow being resolved in C-36; the row leaves once the server
// confirmed (the list is read again, never trimmed on a guess).
const resolving = ref<NoShowView | null>(null)
async function onResolved() {
  resolving.value = null
  await load()
}

function overdueMeta(entry: OverdueView): string {
  const late =
    entry.lateMinutes !== null
      ? sk.adminToday.lateBy.replace('{time}', formatLateMinutes(entry.lateMinutes))
      : formatCount(entry.daysOverdue, sk.adminToday.daysOverdue)
  const shortfall = entry.shortfallDay
    ? ` · ${sk.adminToday.shortfallFrom.replace('{day}', formatDay(entry.shortfallDay))}`
    : ''
  const phone = entry.customerPhone ? ` · ${entry.customerPhone}` : ''
  return `${entry.customerName}${phone} · ${late}${shortfall}`
}

function legTime(leg: LegView): string {
  if (!leg.effectiveTime) return sk.adminDelivery.windows[leg.timeWindow]
  const time = formatClockTime(leg.effectiveTime)
  return leg.phoneConfirmed
    ? sk.adminDelivery.phone.headConfirmed.replace('{time}', time)
    : sk.adminDelivery.requestedTime.replace('{time}', time)
}

function legPlace(leg: LegView): string {
  return leg.municipality ? `${leg.address}, ${leg.municipality}` : leg.address
}

const tomorrowSummary = computed(() =>
  day.value
    ? sk.adminToday.tomorrowSummary
        .replace('{pickups}', String(day.value.tomorrowPickups.length))
        .replace('{legs}', String(day.value.tomorrowDeliveries.length))
    : '',
)

// D-91: the plan's notes as the design's pills.
function noteTone(note: NonNullable<PlanRowView['note']>): 'info' | 'warn' | 'danger' {
  if (note === 'needsCall') return 'warn'
  if (note === 'needsPrice' || note === 'feeToAttest') return 'danger'
  return 'info'
}

// The first timed pickup, as the server ordered the plan.
const nextPickupTime = computed(
  () => day.value?.plan.find((row) => row.kind === 'pickup' && row.time !== null)?.time ?? null,
)

const tiles = computed(() =>
  day.value
    ? [
        {
          id: 'pickups',
          label: sk.adminOverview.tiles.pickups,
          count: day.value.pickups.length,
          to: '/admin/reservations?tab=today',
          action: nextPickupTime.value
            ? sk.adminOverview.tileNext.replace('{time}', formatClockTime(nextPickupTime.value))
            : sk.adminOverview.tileAction,
        },
        {
          id: 'returns',
          label: sk.adminOverview.tiles.returns,
          count: day.value.returns.length,
          to: '/admin/reservations?tab=today',
          action: sk.adminOverview.tileAction,
        },
        {
          id: 'deliveries',
          label: sk.adminOverview.tiles.deliveries,
          count: day.value.deliveries.length,
          to: '/admin/reservations?tab=deliveries',
          action: sk.adminOverview.tileAction,
        },
      ]
    : [],
)
</script>

<template>
  <div class="overview">
    <header class="overview__header">
      <h1 class="overview__title">{{ greeting }}</h1>
      <p v-if="day" class="overview__day">{{ formatWeekdayDay(day.today) }}</p>
    </header>

    <p v-if="status === 'loading'" class="overview__note">{{ sk.adminToday.loading }}</p>
    <AppAlert v-if="status === 'error'" :code="errorCode" />

    <template v-if="day">
      <!-- Today in three figures; each opens where the work is done. -->
      <section class="overview__tiles" :aria-label="sk.adminOverview.tilesLabel">
        <NuxtLink v-for="tile in tiles" :key="tile.id" :to="tile.to" class="overview__tile">
          <span class="overview__tile-label">{{ tile.label }}</span>
          <span class="overview__tile-count">{{ tile.count }}</span>
          <span class="overview__tile-action">{{ tile.action }}</span>
        </NuxtLink>
      </section>

      <!-- Treba vyriešiť: only what applies, the silent failure first (NFR-14). -->
      <section class="overview__card" aria-labelledby="overview-todo">
        <h2 id="overview-todo" class="overview__card-heading">
          <svg
            v-if="todoCount > 0"
            class="overview__todo-icon"
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            aria-hidden="true"
          >
            <path d="M12 3 2 20h20L12 3z" />
            <path d="M12 10v4M12 17v.5" />
          </svg>
          {{ sk.adminOverview.todoHeading }}
          <span v-if="todoCount > 0" class="overview__todo-count">{{
            formatCount(todoCount, sk.adminOverview.todoCount)
          }}</span>
        </h2>
        <p v-if="todoCount === 0" class="overview__all-well">{{ sk.adminOverview.allWell }}</p>
        <ul v-else class="overview__todo">
          <li v-for="line in alertLines" :key="line" class="overview__todo-row">
            <div class="overview__todo-text">
              <p class="overview__todo-title">
                <StatusPill tone="danger">{{ sk.adminOverview.systemPill }}</StatusPill>
                {{ line }}
              </p>
            </div>
            <span class="overview__todo-actions">
              <RowAction to="/admin/status" icon="arrow">{{
                sk.adminOverview.openStatusAction
              }}</RowAction>
            </span>
          </li>
          <li v-if="day.catalog.poolEmptyCount > 0" class="overview__todo-row">
            <div class="overview__todo-text">
              <p class="overview__todo-title">
                <StatusPill tone="warn">{{ sk.adminOverview.toolsPill }}</StatusPill>
                {{
                  sk.adminOverview.poolEmptyTitle.replace(
                    '{count}',
                    String(day.catalog.poolEmptyCount),
                  )
                }}
              </p>
              <p class="overview__todo-meta">{{ poolEmptyText }}</p>
            </div>
            <span class="overview__todo-actions">
              <RowAction to="/admin/naradie?show=poolEmpty" tone="primary">{{
                sk.adminOverview.addUnitsAction
              }}</RowAction>
            </span>
          </li>
          <li v-if="day.catalog.toLabelCount > 0" class="overview__todo-row">
            <div class="overview__todo-text">
              <p class="overview__todo-title">
                <StatusPill tone="neutral">{{ sk.adminOverview.toolsPill }}</StatusPill>
                {{ formatCount(day.catalog.toLabelCount, sk.adminOverview.toLabelTitle) }}
              </p>
              <p class="overview__todo-meta">{{ sk.adminOverview.toLabelHint }}</p>
            </div>
            <span class="overview__todo-actions">
              <RowAction to="/admin/naradie?show=toLabel" icon="print">{{
                sk.adminOverview.printLabelsAction
              }}</RowAction>
            </span>
          </li>
          <li
            v-for="entry in day.overdue"
            :key="`overdue-${entry.reservationId}`"
            class="overview__todo-row"
          >
            <div class="overview__todo-text">
              <p class="overview__todo-title">
                <StatusPill tone="danger">{{ sk.adminToday.overdueBadge }}</StatusPill>
                {{ entry.assetTypeName }}
              </p>
              <p class="overview__todo-meta">{{ overdueMeta(entry) }}</p>
            </div>
            <span class="overview__todo-actions">
              <RowAction
                v-if="entry.customerPhone"
                :href="phoneHref(entry.customerPhone)"
                icon="phone"
                :aria-label="
                  sk.adminCounter.callCustomerAction.replace('{phone}', entry.customerPhone)
                "
                >{{ sk.adminOverview.callAction }}</RowAction
              >
              <RowAction :to="`/admin/counter/assets/${entry.assetId}`" tone="primary">{{
                sk.adminOverview.openUnitAction
              }}</RowAction>
            </span>
          </li>
          <li
            v-for="entry in day.noShows"
            :key="`noshow-${entry.reservationId}`"
            class="overview__todo-row"
          >
            <div class="overview__todo-text">
              <p class="overview__todo-title">
                <StatusPill tone="warn">{{ sk.adminOverview.noShowPill }}</StatusPill>
                {{ entry.assetTypeName }}
              </p>
              <p class="overview__todo-meta">
                {{ entry.customerName }}
                <template v-if="entry.customerPhone"> · {{ entry.customerPhone }}</template>
                · {{ formatRentalPeriod(entry.period) }}
              </p>
            </div>
            <span class="overview__todo-actions">
              <RowAction
                v-if="entry.customerPhone"
                :href="phoneHref(entry.customerPhone)"
                icon="phone"
                :aria-label="
                  sk.adminCounter.callCustomerAction.replace('{phone}', entry.customerPhone)
                "
                >{{ sk.adminOverview.callAction }}</RowAction
              >
              <RowAction tone="primary" @click="resolving = entry">{{
                sk.adminOverview.resolveAction
              }}</RowAction>
            </span>
          </li>
        </ul>
      </section>

      <!-- Dnešný plán: day rentals first (any time the shop is open), then by time. -->
      <section class="overview__card" aria-labelledby="overview-plan">
        <h2 id="overview-plan" class="overview__card-heading">
          {{ sk.adminOverview.planHeading }}
        </h2>
        <p v-if="day.plan.length === 0" class="overview__note">
          {{ sk.adminToday.nothingWaiting }}
        </p>
        <AppTable v-else class="overview__plan">
          <thead>
            <tr>
              <th scope="col">{{ sk.adminOverview.planColumns.time }}</th>
              <th scope="col">{{ sk.adminOverview.planColumns.kind }}</th>
              <th scope="col">{{ sk.adminOverview.planColumns.subject }}</th>
              <th scope="col">{{ sk.adminOverview.planColumns.customer }}</th>
              <th scope="col">{{ sk.adminOverview.planColumns.note }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in day.plan" :key="row.key">
              <td class="overview__time" :data-label="sk.adminOverview.planColumns.time">
                {{ row.time ? formatClockTime(row.time) : sk.adminOverview.allDay }}
              </td>
              <td :data-label="sk.adminOverview.planColumns.kind">
                {{ sk.adminOverview.planKinds[row.kind] }}
              </td>
              <td :data-label="sk.adminOverview.planColumns.subject">{{ row.subject }}</td>
              <td :data-label="sk.adminOverview.planColumns.customer">
                {{ row.customerName ?? '' }}
              </td>
              <td :data-label="sk.adminOverview.planColumns.note">
                <StatusPill v-if="row.note" :tone="noteTone(row.note)">{{
                  sk.adminToday[row.note]
                }}</StatusPill>
              </td>
            </tr>
          </tbody>
        </AppTable>
      </section>

      <!-- Zajtra: collapsed, to prepare tools the day before (D-79). -->
      <details class="overview__card overview__tomorrow">
        <summary>
          <span class="overview__card-heading">{{
            sk.adminToday.tomorrowHeading.replace('{day}', formatWeekdayDay(day.tomorrow))
          }}</span>
          <span class="overview__note">{{ tomorrowSummary }}</span>
        </summary>
        <p
          v-if="day.tomorrowPickups.length === 0 && day.tomorrowDeliveries.length === 0"
          class="overview__note"
        >
          {{ sk.adminToday.tomorrowEmpty }}
        </p>
        <ul class="overview__todo">
          <li
            v-for="entry in day.tomorrowPickups"
            :key="entry.reservationId"
            class="overview__todo-row"
          >
            <div class="overview__todo-text">
              <p class="overview__todo-title">
                {{ entry.customerName }} — {{ entry.assetTypeName }}
              </p>
              <p class="overview__todo-meta">
                {{ formatRentalPeriod(entry.period) }}
                <template v-if="entry.viaDelivery"> · {{ sk.adminToday.viaDelivery }}</template>
              </p>
            </div>
          </li>
          <li
            v-for="leg in day.tomorrowDeliveries"
            :key="`leg-${leg.deliveryId}`"
            class="overview__todo-row"
          >
            <div class="overview__todo-text">
              <p class="overview__todo-title">
                {{ sk.adminDelivery.legs[leg.leg] }} {{ legTime(leg) }} — {{ legPlace(leg) }}
              </p>
              <p v-if="leg.customerName" class="overview__todo-meta">{{ leg.customerName }}</p>
            </div>
          </li>
        </ul>
      </details>
    </template>

    <NoShowResolveDialog :target="resolving" @close="resolving = null" @resolved="onResolved" />
  </div>
</template>

<style scoped>
.overview {
  box-sizing: border-box;
  max-width: var(--ht-admin-page-width);
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: var(--ht-space-5);
  padding: var(--ht-space-5) var(--ht-space-4) var(--ht-space-7);
}

.overview__header {
  display: flex;
  flex-direction: column;
  gap: var(--ht-space-1);
}

.overview__title {
  margin: 0;
  font-size: var(--ht-text-5);
}

.overview__day,
.overview__note {
  margin: 0;
  color: var(--ht-ink-muted);
}

.overview__tiles {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(calc(var(--ht-space-7) * 4), 1fr));
  gap: var(--ht-space-4);
}

.overview__tile {
  display: flex;
  flex-direction: column;
  gap: var(--ht-space-1);
  padding: var(--ht-space-4);
  background: var(--ht-surface);
  border: var(--ht-line-width) solid var(--ht-line);
  border-radius: var(--ht-radius-card);
  color: var(--ht-ink);
  text-decoration: none;
}

.overview__tile:hover {
  border-color: var(--ht-ink-muted);
}

.overview__tile:focus-visible,
.overview__action:focus-visible {
  outline: var(--ht-focus-ring-width) solid var(--ht-signal-deep);
  outline-offset: var(--ht-focus-ring-offset);
}

.overview__tile-label {
  color: var(--ht-ink-muted);
  font-size: var(--ht-text-2);
}

.overview__tile-count {
  font-size: var(--ht-text-6);
  font-weight: 700;
  line-height: 1.1;
}

.overview__tile-action {
  color: var(--ht-brand);
  font-size: var(--ht-text-2);
  font-weight: 600;
}

.overview__card {
  display: flex;
  flex-direction: column;
  gap: var(--ht-space-3);
  padding: var(--ht-space-4);
  background: var(--ht-surface);
  border: var(--ht-line-width) solid var(--ht-line);
  border-radius: var(--ht-radius-card);
}

.overview__card-heading {
  display: flex;
  align-items: center;
  gap: var(--ht-space-2);
  margin: 0;
  font-size: var(--ht-text-4);
  font-weight: 700;
}

.overview__todo-count {
  color: var(--ht-warn-ink);
  font-size: var(--ht-text-2);
  font-weight: 500;
}

.overview__todo-icon {
  flex: none;
  color: var(--ht-warn);
}

.overview__all-well {
  margin: 0;
  color: var(--ht-ok);
  font-weight: 600;
}

.overview__todo {
  margin: 0;
  padding: 0;
  list-style: none;
}

.overview__todo-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--ht-space-2) var(--ht-space-4);
  padding: var(--ht-space-3) 0;
  border-top: var(--ht-line-width) solid var(--ht-line);
}

.overview__todo-row:first-child {
  border-top: 0;
}

.overview__todo-text {
  flex: 1 1 24rem;
  min-width: 0;
}

.overview__todo-title,
.overview__todo-meta {
  margin: 0;
}

.overview__todo-title {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--ht-space-2);
  font-weight: 600;
}

.overview__todo-meta {
  color: var(--ht-ink-muted);
  font-size: var(--ht-text-2);
}

.overview__todo-actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--ht-space-2);
}

/* The design's buttons: condensed capitals, a hairline, the brand for the main one. */
.overview__action {
  display: inline-flex;
  align-items: center;
  min-height: var(--ht-hit-min);
  padding: 0 var(--ht-space-4);
  border: var(--ht-line-width) solid var(--ht-line);
  border-radius: var(--ht-button-radius);
  background: var(--ht-surface);
  color: var(--ht-ink);
  font-family: var(--ht-button-font);
  font-size: var(--ht-text-2);
  font-weight: var(--ht-button-weight);
  letter-spacing: var(--ht-button-tracking);
  text-transform: var(--ht-button-case);
  text-decoration: none;
  white-space: nowrap;
}

.overview__action--primary {
  border-color: var(--ht-button-primary-bg);
  background: var(--ht-button-primary-bg);
  color: var(--ht-on-signal);
}

.overview__time {
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}

/* Phone: three small tiles side by side; the plan as stacked rows. */
@media (max-width: 640px) {
  .overview__tiles {
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: var(--ht-space-2);
  }

  .overview__tile {
    padding: var(--ht-space-3);
  }

  .overview__tile-count {
    font-size: var(--ht-text-5);
  }

  .overview__tile-label {
    font-size: var(--ht-text-1);
  }

  .overview__tile-action {
    display: none;
  }

  .overview__plan :deep(thead) {
    display: none;
  }

  .overview__plan :deep(tr) {
    display: grid;
    grid-template-columns: 4rem minmax(0, 1fr);
    column-gap: var(--ht-space-3);
    padding: var(--ht-space-3) 0;
    border-top: var(--ht-line-width) solid var(--ht-line);
  }

  .overview__plan :deep(td) {
    grid-column: 2;
    padding: 0;
    border: 0;
  }

  .overview__plan :deep(td.overview__time) {
    grid-column: 1;
    grid-row: 1 / span 4;
    font-weight: 600;
  }

  .overview__plan :deep(td:nth-child(2)) {
    color: var(--ht-ink-muted);
    font-size: var(--ht-text-1);
  }

  .overview__plan :deep(td:nth-child(3)) {
    font-weight: 600;
  }

  .overview__plan :deep(td:empty) {
    display: none;
  }
}

.overview__tomorrow summary {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: var(--ht-space-3);
  cursor: pointer;
}
</style>
