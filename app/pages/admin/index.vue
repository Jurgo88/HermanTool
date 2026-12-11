<script setup lang="ts">
// S-31 Dnes (D-79, #316): the admin's home — the Tenant's day on the light
// admin surface. Read-only: every row links to the screen where the work is
// done (S-08, S-13, the NoShow view, S-29, S-21); nothing here changes state.
// Every list, figure and day comes from GET /api/admin/today (D-51); the
// page only formats.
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
}

interface LegView {
  deliveryId: number
  leg: 'delivery' | 'collection'
  requestedTime: string | null
  effectiveTime: string | null
  phoneConfirmed: boolean
  timeWindow: 'morning' | 'afternoon'
  address: string
  municipality: string | null
  customerName: string | null
  customerPhone: string | null
  needsPrice: boolean
  feeToAttest: boolean
  needsCall: boolean
}

interface TodayView {
  today: string
  tomorrow: string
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

const nothingWaitingToday = computed(
  () => !!day.value && day.value.pickups.length === 0 && day.value.returns.length === 0,
)

// D-80: the time agreed on the phone call, else the Customer's request.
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
</script>

<template>
  <div class="today">
    <header class="today__header">
      <h1 class="today__title">{{ sk.adminToday.title }}</h1>
      <p v-if="day" class="today__day">{{ formatWeekdayDay(day.today) }}</p>
    </header>

    <p v-if="status === 'loading'" class="today__note">{{ sk.adminToday.loading }}</p>
    <AppAlert v-if="status === 'error'" :code="errorCode" />

    <template v-if="day">
      <!-- Upozornenia: the silent failure first (NFR-14). -->
      <section
        v-if="alertLines.length > 0"
        class="today__card today__card--alert"
        aria-labelledby="today-alerts"
      >
        <h2 id="today-alerts">{{ sk.adminToday.alertsHeading }}</h2>
        <ul class="today__plain-list">
          <li v-for="line in alertLines" :key="line">{{ line }}</li>
        </ul>
        <NuxtLink to="/admin/status" class="today__link">{{
          sk.adminToday.toStatusAction
        }}</NuxtLink>
      </section>

      <!-- Po termíne: derived (FR-28), ranked by shortfall (FR-29). -->
      <section v-if="day.overdue.length > 0" class="today__card" aria-labelledby="today-overdue">
        <h2 id="today-overdue">{{ sk.adminToday.overdueHeading }}</h2>
        <ul class="today__rows">
          <li v-for="entry in day.overdue" :key="entry.reservationId" class="today__row">
            <div class="today__row-main">
              <p class="today__row-title">{{ entry.customerName }} — {{ entry.assetTypeName }}</p>
              <p class="today__row-meta">
                <DerivedBadge>{{ sk.adminToday.overdueBadge }}</DerivedBadge>
                {{
                  entry.lateMinutes !== null
                    ? sk.adminToday.lateBy.replace('{time}', formatLateMinutes(entry.lateMinutes))
                    : formatCount(entry.daysOverdue, sk.adminToday.daysOverdue)
                }}
                <template v-if="entry.shortfallDay">
                  ·
                  {{ sk.adminToday.shortfallFrom.replace('{day}', formatDay(entry.shortfallDay)) }}
                </template>
              </p>
            </div>
            <div class="today__row-actions">
              <a
                v-if="entry.customerPhone"
                :href="phoneHref(entry.customerPhone)"
                class="today__link"
              >
                {{ sk.adminCounter.callCustomerAction.replace('{phone}', entry.customerPhone) }}
              </a>
              <NuxtLink :to="`/admin/counter/assets/${entry.assetId}`" class="today__link">
                {{ sk.adminToday.openAssetAction }}
              </NuxtLink>
            </div>
          </li>
        </ul>
      </section>

      <!-- Výdaje / Vrátenia: the S-08 worklist still open. -->
      <section class="today__card" aria-labelledby="today-counter">
        <h2 id="today-counter" class="today__visually-quiet">
          {{ sk.adminToday.pickupsHeading }} · {{ sk.adminToday.returnsHeading }}
        </h2>
        <p v-if="nothingWaitingToday" class="today__note">{{ sk.adminToday.nothingWaiting }}</p>
        <div v-else class="today__columns">
          <div v-for="block in ['pickups', 'returns'] as const" :key="block">
            <h3>
              {{
                block === 'pickups' ? sk.adminToday.pickupsHeading : sk.adminToday.returnsHeading
              }}
              <span class="today__count">{{ day[block].length }}</span>
            </h3>
            <ul class="today__rows">
              <li v-for="entry in day[block]" :key="entry.reservationId" class="today__row">
                <div class="today__row-main">
                  <p class="today__row-title">
                    {{ entry.customerName }} — {{ entry.assetTypeName }}
                  </p>
                  <p class="today__row-meta">
                    {{ formatRentalPeriod(entry.period) }}
                    <template v-if="entry.viaDelivery">
                      ·
                      {{
                        block === 'pickups'
                          ? sk.adminToday.viaDelivery
                          : sk.adminToday.viaCollection
                      }}
                    </template>
                  </p>
                </div>
                <div class="today__row-actions">
                  <a
                    v-if="entry.customerPhone"
                    :href="phoneHref(entry.customerPhone)"
                    class="today__link"
                  >
                    {{ sk.adminCounter.callCustomerAction.replace('{phone}', entry.customerPhone) }}
                  </a>
                </div>
              </li>
            </ul>
          </div>
        </div>
        <NuxtLink to="/admin/counter" class="today__link">{{
          sk.adminToday.toCounterAction
        }}</NuxtLink>
      </section>

      <!-- Nedostavili sa: derived (D-17); no cancel action (OQ #1). -->
      <section v-if="day.noShows.length > 0" class="today__card" aria-labelledby="today-noshows">
        <h2 id="today-noshows">{{ sk.adminToday.noShowsHeading }}</h2>
        <ul class="today__rows">
          <li v-for="entry in day.noShows" :key="entry.reservationId" class="today__row">
            <div class="today__row-main">
              <p class="today__row-title">{{ entry.customerName }} — {{ entry.assetTypeName }}</p>
              <p class="today__row-meta">
                <DerivedBadge tone="noshow">{{ sk.adminToday.noShowBadge }}</DerivedBadge>
                {{ formatRentalPeriod(entry.period) }}
              </p>
            </div>
            <div class="today__row-actions">
              <a
                v-if="entry.customerPhone"
                :href="phoneHref(entry.customerPhone)"
                class="today__link"
              >
                {{ sk.adminCounter.callCustomerAction.replace('{phone}', entry.customerPhone) }}
              </a>
            </div>
          </li>
        </ul>
        <NuxtLink to="/admin/counter/no-shows" class="today__link">{{
          sk.adminToday.toNoShowsAction
        }}</NuxtLink>
      </section>

      <!-- Dovoz a odvoz dnes: S-29's legs for today. -->
      <section
        v-if="day.deliveries.length > 0"
        class="today__card"
        aria-labelledby="today-deliveries"
      >
        <h2 id="today-deliveries">{{ sk.adminToday.deliveriesHeading }}</h2>
        <ul class="today__rows">
          <li v-for="leg in day.deliveries" :key="leg.deliveryId" class="today__row">
            <div class="today__row-main">
              <p class="today__row-title">
                {{ sk.adminDelivery.legs[leg.leg] }} {{ legTime(leg) }} — {{ legPlace(leg) }}
              </p>
              <p class="today__row-meta">
                <template v-if="leg.customerName">{{ leg.customerName }}</template>
                <DerivedBadge v-if="leg.needsPrice">{{ sk.adminToday.needsPrice }}</DerivedBadge>
                <DerivedBadge v-if="leg.feeToAttest">{{ sk.adminToday.feeToAttest }}</DerivedBadge>
                <DerivedBadge v-if="leg.needsCall" tone="noshow">{{
                  sk.adminToday.needsCall
                }}</DerivedBadge>
              </p>
            </div>
            <div class="today__row-actions">
              <a v-if="leg.customerPhone" :href="phoneHref(leg.customerPhone)" class="today__link">
                {{ sk.adminCounter.callCustomerAction.replace('{phone}', leg.customerPhone) }}
              </a>
            </div>
          </li>
        </ul>
        <NuxtLink to="/admin/delivery" class="today__link">{{
          sk.adminToday.toDeliveryAction
        }}</NuxtLink>
      </section>

      <!-- Zajtra: collapsed, to prepare tools the day before (D-79). -->
      <details class="today__card today__tomorrow">
        <summary>
          <span class="today__tomorrow-heading">{{
            sk.adminToday.tomorrowHeading.replace('{day}', formatWeekdayDay(day.tomorrow))
          }}</span>
          <span class="today__note">{{ tomorrowSummary }}</span>
        </summary>
        <p
          v-if="day.tomorrowPickups.length === 0 && day.tomorrowDeliveries.length === 0"
          class="today__note"
        >
          {{ sk.adminToday.tomorrowEmpty }}
        </p>
        <ul class="today__rows">
          <li v-for="entry in day.tomorrowPickups" :key="entry.reservationId" class="today__row">
            <div class="today__row-main">
              <p class="today__row-title">{{ entry.customerName }} — {{ entry.assetTypeName }}</p>
              <p class="today__row-meta">
                {{ formatRentalPeriod(entry.period) }}
                <template v-if="entry.viaDelivery"> · {{ sk.adminToday.viaDelivery }}</template>
              </p>
            </div>
          </li>
          <li
            v-for="leg in day.tomorrowDeliveries"
            :key="`leg-${leg.deliveryId}`"
            class="today__row"
          >
            <div class="today__row-main">
              <p class="today__row-title">
                {{ sk.adminDelivery.legs[leg.leg] }} {{ legTime(leg) }} — {{ legPlace(leg) }}
              </p>
              <p v-if="leg.customerName || leg.needsPrice || leg.needsCall" class="today__row-meta">
                <template v-if="leg.customerName">{{ leg.customerName }}</template>
                <DerivedBadge v-if="leg.needsPrice">{{ sk.adminToday.needsPrice }}</DerivedBadge>
                <DerivedBadge v-if="leg.needsCall" tone="noshow">{{
                  sk.adminToday.needsCall
                }}</DerivedBadge>
              </p>
            </div>
          </li>
        </ul>
      </details>
    </template>
  </div>
</template>

<style scoped>
.today {
  display: flex;
  flex-direction: column;
  gap: var(--ht-space-4);
  padding: var(--ht-space-5) var(--ht-space-4);
}

.today__header {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: var(--ht-space-3);
}

.today__title {
  margin: 0;
  font-size: var(--ht-text-5);
}

.today__day {
  margin: 0;
  color: var(--ht-ink-muted);
}

.today__card {
  display: flex;
  flex-direction: column;
  gap: var(--ht-space-3);
  padding: var(--ht-space-4);
  background: var(--ht-surface);
  border: var(--ht-line-width) solid var(--ht-line);
  border-radius: var(--ht-radius-card);
}

.today__card--alert {
  border-color: var(--ht-derived-overdue);
}

.today__card h2,
.today__tomorrow-heading {
  margin: 0;
  font-size: var(--ht-text-4);
  font-weight: 700;
}

.today__card h3 {
  display: flex;
  align-items: center;
  gap: var(--ht-space-2);
  margin: 0 0 var(--ht-space-2);
  font-size: var(--ht-text-4);
}

/* The pickups/returns card names itself in its column headings; the h2 is
 * kept for the outline but not repeated visually. */
.today__visually-quiet {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}

.today__count {
  font-family: var(--ht-font-condensed);
  font-size: var(--ht-text-2);
  color: var(--ht-ink-muted);
}

.today__columns {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(calc(var(--ht-space-7) * 6), 1fr));
  gap: var(--ht-space-4);
}

.today__plain-list,
.today__rows {
  margin: 0;
  padding: 0;
  list-style: none;
}

.today__plain-list li + li {
  margin-top: var(--ht-space-1);
}

.today__row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--ht-space-2) var(--ht-space-4);
  padding: var(--ht-space-2) 0;
  border-top: var(--ht-line-width) solid var(--ht-line);
}

.today__row:first-child {
  border-top: 0;
}

.today__row-main {
  min-width: 0;
}

.today__row-title,
.today__row-meta {
  margin: 0;
}

.today__row-title {
  font-weight: 600;
}

.today__row-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--ht-space-2);
  color: var(--ht-ink-muted);
  font-size: var(--ht-text-2);
}

.today__row-actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--ht-space-3);
}

.today__link {
  align-self: flex-start;
  display: inline-flex;
  align-items: center;
  min-height: var(--ht-hit-min);
  color: var(--ht-ink);
  font-weight: 600;
  text-decoration: underline;
  text-underline-offset: 3px;
}

.today__note {
  margin: 0;
  color: var(--ht-ink-muted);
}

.today__tomorrow summary {
  list-style: none;
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: var(--ht-space-3);
  min-height: var(--ht-hit-min);
  cursor: pointer;
}

/* The flex summary loses the native marker; draw one that turns when open. */
.today__tomorrow summary::-webkit-details-marker {
  display: none;
}

.today__tomorrow summary::before {
  content: '▸';
  align-self: center;
  color: var(--ht-ink-muted);
  transition: transform var(--ht-motion);
}

.today__tomorrow[open] summary::before {
  transform: rotate(90deg);
}

@media (prefers-reduced-motion: reduce) {
  .today__tomorrow summary::before {
    transition: none;
  }
}

.today a:focus-visible,
.today summary:focus-visible {
  outline: var(--ht-focus-ring-width) solid var(--ht-signal-deep);
  outline-offset: var(--ht-focus-ring-offset);
}
</style>
