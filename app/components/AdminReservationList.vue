<script setup lang="ts">
// The Všetky tab of Rezervácie (D-90, #356; was the whole page).
// S-30 Rezervácie: read-only list of Reservations grouped by
// ReservationGroup (D-13) — one Customer, one payment, one row per
// Reservation because each owns its RentalPeriod. Two clocks per row
// (TwoClockRow, C-16): the stored commercial state as a solid StateChip
// (FR-28) and the physical side derived from the RentalAgreement. No
// actions here beyond pointing at the counter and keeping a group out of
// Štatistiky (D-94, C-38); cancelling waits on OQ #1.
// Days and states come from the server; the filter lives in the URL.
import { sk } from '~/i18n/sk'
import { formatCount, formatDateTime, formatDay, formatRentalPeriod } from '~/utils/format'
import { getErrorCode } from '~/utils/error-code'
import { phoneHref } from '~/utils/phone'
import type { StatisticsExclusionTarget } from '~/components/StatisticsExclusionDialog.vue'
import {
  ALL_STATES,
  filterFromQuery,
  filterToQuery,
  type ReservationListFilter,
  type ReservationStateView,
} from '~/utils/reservation-list-filter'

type PossessionView = 'not_handed_out' | 'with_customer' | 'returned' | 'lost'

interface EntryView {
  reservationId: number
  assetTypeName: string
  period: { startDay: string; endDay: string; startMinute?: number; endMinute?: number }
  state: ReservationStateView
  pendingExpiresAt: string | null
  possession: PossessionView
  rentalAgreementId: number | null
  pickupToday: boolean
}

interface GroupView {
  reservationGroupId: number
  paymentMethod: 'online' | 'on_site'
  hasDelivery: boolean
  customer: { id: number; name: string | null; phone: string | null } | null
  reservations: EntryView[]
  excludedFromStatistics: boolean
}

interface ListView {
  today: string
  fromDay: string
  toDay: string
  truncated: boolean
  groups: GroupView[]
}

const MAX_ROWS = 500

const handleAuthError = useOperatorAuthError()
const route = useRoute()
const router = useRouter()
const requestFetch = useRequestFetch()

const form = reactive<ReservationListFilter>(filterFromQuery(route.query))
const list = ref<ListView | null>(null)
const status = ref<'idle' | 'loading' | 'error'>('idle')
const errorMessage = ref<string | null>(null)

function errorText(err: unknown): string {
  const code = getErrorCode(err)
  return (
    (code ? (sk.errors.operator as Record<string, string>)[code] : undefined) ??
    sk.adminReservations.loadError
  )
}

async function load() {
  status.value = 'loading'
  errorMessage.value = null
  try {
    const filter = filterFromQuery(route.query)
    list.value = await requestFetch<ListView>('/api/admin/reservations', {
      query: { window: filter.window, ...filterToQuery(filter), states: filter.states.join(',') },
    })
    status.value = 'idle'
  } catch (err) {
    if ((await handleAuthError(err)) !== 'unhandled') return
    errorMessage.value = errorText(err)
    status.value = 'error'
  }
}

await load()

// The filter shares the URL with the page's tab: only a change of the filter
// itself reloads the list.
const filterKey = (query: typeof route.query) =>
  JSON.stringify(filterToQuery(filterFromQuery(query)))
watch(
  () => filterKey(route.query),
  () => {
    Object.assign(form, filterFromQuery(route.query))
    load()
  },
)

function apply() {
  const next = filterToQuery(form)
  // Same filter again: the URL does not change, so reload by hand.
  if (JSON.stringify(next) === JSON.stringify(filterToQuery(filterFromQuery(route.query)))) {
    load()
    return
  }
  router.replace({ query: { ...next, tab: route.query.tab } })
}

function toggleState(state: ReservationStateView, checked: boolean) {
  form.states = checked
    ? ALL_STATES.filter((s) => s === state || form.states.includes(s))
    : form.states.filter((s) => s !== state)
}

const stateTone = (state: ReservationStateView) => state

function customerLabel(group: GroupView): string {
  if (!group.customer) return sk.adminReservations.unknownCustomer
  return group.customer.name ?? sk.adminReservations.erasedCustomer
}

// D-94: keep a group out of Štatistiky (dialog), or put it back (one click,
// reversible). The mark shows only once the server confirmed it.
const exclusionTarget = ref<StatisticsExclusionTarget | null>(null)
const restoring = ref<number | null>(null)
const restoreError = ref<{ groupId: number; code: string } | null>(null)

function setExcluded(groupId: number, excluded: boolean) {
  const group = list.value?.groups.find((g) => g.reservationGroupId === groupId)
  if (group) group.excludedFromStatistics = excluded
}

function openExclusion(group: GroupView) {
  exclusionTarget.value = {
    reservationGroupId: group.reservationGroupId,
    customerName: customerLabel(group),
    assetTypeNames: group.reservations.map((r) => r.assetTypeName),
  }
}

function onExcluded(groupId: number) {
  setExcluded(groupId, true)
  exclusionTarget.value = null
}

async function restore(group: GroupView) {
  restoring.value = group.reservationGroupId
  restoreError.value = null
  try {
    await $fetch(`/api/admin/reservation-groups/${group.reservationGroupId}/statistics-exclusion`, {
      method: 'POST',
      body: { excluded: false, note: '' },
    })
    setExcluded(group.reservationGroupId, false)
  } catch (err) {
    if ((await handleAuthError(err)) !== 'unhandled') return
    restoreError.value = {
      groupId: group.reservationGroupId,
      code: getErrorCode(err) ?? 'UNKNOWN',
    }
  } finally {
    restoring.value = null
  }
}

const rowCount = computed(
  () => list.value?.groups.reduce((sum, g) => sum + g.reservations.length, 0) ?? 0,
)
</script>

<template>
  <div class="reservations-admin">
    <!-- D-92: the filter in one compact row; it still lives in the URL. -->
    <form
      class="reservations-admin__filters"
      :aria-label="sk.adminReservations.filtersHeading"
      @submit.prevent="apply"
    >
      <label class="reservations-admin__field">
        <span class="reservations-admin__label">{{ sk.adminReservations.windowLabel }}</span>
        <select v-model="form.window">
          <option value="upcoming">{{ sk.adminReservations.windows.upcoming }}</option>
          <option value="current">{{ sk.adminReservations.windows.current }}</option>
          <option value="custom">{{ sk.adminReservations.windows.custom }}</option>
        </select>
      </label>
      <template v-if="form.window === 'custom'">
        <label class="reservations-admin__field">
          <span class="reservations-admin__label">{{ sk.adminReservations.fromLabel }}</span>
          <input v-model="form.from" type="date" required />
        </label>
        <label class="reservations-admin__field">
          <span class="reservations-admin__label">{{ sk.adminReservations.toLabel }}</span>
          <input v-model="form.to" type="date" required />
        </label>
      </template>
      <label class="reservations-admin__field reservations-admin__field--grow">
        <span class="reservations-admin__label">{{ sk.adminReservations.searchLabel }}</span>
        <input
          v-model="form.q"
          type="search"
          maxlength="100"
          :placeholder="sk.adminReservations.searchPlaceholder"
        />
      </label>
      <fieldset class="reservations-admin__states">
        <legend class="reservations-admin__label">{{ sk.adminReservations.statesLabel }}</legend>
        <label v-for="state in ALL_STATES" :key="state" class="reservations-admin__state">
          <input
            type="checkbox"
            :checked="form.states.includes(state)"
            @change="toggleState(state, ($event.target as HTMLInputElement).checked)"
          />
          <span>{{ sk.adminReservations.states[state] }}</span>
        </label>
      </fieldset>
      <AppButton type="submit" :pending="status === 'loading'">
        {{ sk.adminReservations.applyAction }}
      </AppButton>
    </form>

    <div aria-live="polite" class="reservations-admin__results">
      <AppAlert v-if="status === 'error'" :message="errorMessage" />
      <AppButton v-if="status === 'error'" variant="secondary" @click="load">
        {{ sk.adminReservations.retryAction }}
      </AppButton>

      <template v-else-if="list">
        <p class="reservations-admin__note">
          {{
            sk.adminReservations.rangeSummary
              .replace('{from}', formatDay(list.fromDay))
              .replace('{to}', formatDay(list.toDay))
          }}
          · {{ formatCount(rowCount, sk.adminReservations.rowCount) }}
        </p>
        <AppAlert
          v-if="list.truncated"
          variant="warn"
          :message="sk.adminReservations.truncated.replace('{count}', String(MAX_ROWS))"
        />
        <EmptyState v-if="rowCount === 0" :message="sk.adminReservations.empty" />

        <!-- One ReservationGroup = one Customer and payment (D-13): a heading
          row, then one row per Reservation with both clocks side by side —
          the stored state as a StateChip, the physical side in words (D-47). -->
        <div v-else class="reservations-admin__table">
          <AppTable>
            <thead>
              <tr>
                <th scope="col">{{ sk.adminReservations.columns.tool }}</th>
                <th scope="col">{{ sk.adminReservations.expectedLabel }}</th>
                <th scope="col">{{ sk.adminReservations.columns.state }}</th>
                <th scope="col">{{ sk.adminReservations.actualLabel }}</th>
                <th scope="col">
                  <span class="reservations-admin__visually-hidden">{{
                    sk.adminReservations.actionColumn
                  }}</span>
                </th>
              </tr>
            </thead>
            <tbody v-for="group in list.groups" :key="group.reservationGroupId">
              <tr class="reservations-admin__group-row">
                <th colspan="5" scope="rowgroup">
                  <span class="reservations-admin__group-head">
                    <span class="reservations-admin__customer">{{ customerLabel(group) }}</span>
                    <span v-if="group.customer?.phone" class="reservations-admin__phone">{{
                      group.customer.phone
                    }}</span>
                    <StatusPill tone="neutral">{{
                      sk.adminReservations.paymentMethods[group.paymentMethod]
                    }}</StatusPill>
                    <StatusPill v-if="group.hasDelivery" tone="info">{{
                      sk.adminReservations.deliveryBadge
                    }}</StatusPill>
                    <StatusPill v-if="group.excludedFromStatistics" tone="warn">{{
                      sk.adminReservations.excludedBadge
                    }}</StatusPill>
                    <RowAction
                      v-if="group.customer?.phone"
                      class="reservations-admin__call"
                      :href="phoneHref(group.customer.phone)"
                      icon="phone"
                      :aria-label="
                        sk.adminReservations.callCustomerAction.replace(
                          '{phone}',
                          group.customer.phone,
                        )
                      "
                      >{{ sk.adminReservations.callAction }}</RowAction
                    >
                    <!-- D-95: the rare action behind „⋯“, not text on every row. -->
                    <RowMenu
                      class="reservations-admin__exclusion"
                      :label="
                        sk.adminReservations.moreActions.replace('{name}', customerLabel(group))
                      "
                      :entries="[
                        group.excludedFromStatistics
                          ? {
                              key: 'include',
                              text: sk.adminReservations.includeShort,
                              disabled: restoring === group.reservationGroupId,
                            }
                          : { key: 'exclude', text: sk.adminReservations.excludeShort },
                      ]"
                      @select="(key) => (key === 'include' ? restore(group) : openExclusion(group))"
                    />
                  </span>
                  <AppAlert
                    v-if="restoreError?.groupId === group.reservationGroupId"
                    :code="restoreError.code"
                  />
                </th>
              </tr>
              <tr v-for="entry in group.reservations" :key="entry.reservationId">
                <td class="reservations-admin__tool">{{ entry.assetTypeName }}</td>
                <td class="reservations-admin__period">{{ formatRentalPeriod(entry.period) }}</td>
                <td>
                  <StateChip
                    :tone="stateTone(entry.state)"
                    :label="sk.adminReservations.states[entry.state]"
                  />
                  <span
                    v-if="entry.pendingExpiresAt"
                    class="reservations-admin__note reservations-admin__expires"
                  >
                    {{
                      sk.adminReservations.pendingUntil.replace(
                        '{time}',
                        formatDateTime(entry.pendingExpiresAt),
                      )
                    }}
                  </span>
                </td>
                <td class="reservations-admin__actual">
                  {{ sk.adminReservations.possession[entry.possession] }}
                </td>
                <td class="reservations-admin__action">
                  <RowAction v-if="entry.pickupToday" to="/admin/counter" tone="primary">{{
                    sk.adminReservations.handOutAction
                  }}</RowAction>
                </td>
              </tr>
            </tbody>
          </AppTable>
        </div>
      </template>

      <p v-else-if="status === 'loading'" aria-busy="true">{{ sk.adminReservations.loading }}</p>
    </div>

    <StatisticsExclusionDialog
      :target="exclusionTarget"
      @close="exclusionTarget = null"
      @excluded="onExcluded"
    />
  </div>
</template>

<style scoped>
.reservations-admin {
  display: flex;
  flex-direction: column;
  gap: var(--ht-space-4);
}

.reservations-admin__filters {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  gap: var(--ht-space-3) var(--ht-space-4);
  padding: var(--ht-space-4);
  border: var(--ht-line-width) solid var(--ht-line);
  border-radius: var(--ht-radius-card);
  background: var(--ht-surface);
}

.reservations-admin__field {
  display: flex;
  flex-direction: column;
  gap: var(--ht-space-1);
}

.reservations-admin__field--grow {
  flex: 1 1 14rem;
}

.reservations-admin__label {
  color: var(--ht-ink-muted);
  font-size: var(--ht-text-1);
  font-weight: 500;
}

.reservations-admin__field select,
.reservations-admin__field input {
  min-height: var(--ht-hit-min);
  padding: 0 var(--ht-space-3);
  border: var(--ht-line-width) solid var(--ht-line-strong);
  border-radius: var(--ht-radius-card);
  background: var(--ht-surface);
  color: var(--ht-ink);
  font: inherit;
}

.reservations-admin__states {
  display: flex;
  flex-wrap: wrap;
  gap: var(--ht-space-2);
  margin: 0;
  padding: 0;
  border: 0;
}

.reservations-admin__states legend {
  margin-bottom: var(--ht-space-1);
}

/* Each state is a toggle pill; the native checkbox stays for the keyboard. */
.reservations-admin__state {
  display: inline-flex;
  align-items: center;
  gap: var(--ht-space-2);
  min-height: var(--ht-hit-min);
  padding: 0 var(--ht-space-3);
  border: var(--ht-line-width) solid var(--ht-line);
  border-radius: var(--ht-radius-pill);
  background: var(--ht-surface);
  font-size: var(--ht-text-2);
  cursor: pointer;
}

.reservations-admin__state:has(input:checked) {
  border-color: var(--ht-brand);
  background: var(--ht-brand-tint);
  color: var(--ht-brand);
  font-weight: 600;
}

.reservations-admin__state input {
  accent-color: var(--ht-brand);
}

.reservations-admin__results {
  display: flex;
  flex-direction: column;
  gap: var(--ht-space-3);
}

.reservations-admin__note {
  margin: 0;
  color: var(--ht-ink-muted);
  font-size: var(--ht-text-2);
}

.reservations-admin__table {
  border: var(--ht-line-width) solid var(--ht-line);
  border-radius: var(--ht-radius-card);
  background: var(--ht-surface);
  overflow: hidden;
}

.reservations-admin__group-row th {
  padding: var(--ht-space-3);
  background: var(--ht-paper);
  border-bottom: var(--ht-line-width) solid var(--ht-line);
  text-align: left;
  text-transform: none;
  letter-spacing: normal;
  font-family: var(--ht-font-sans);
  color: var(--ht-ink);
}

.reservations-admin__group-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--ht-space-2) var(--ht-space-3);
}

.reservations-admin__customer {
  font-size: var(--ht-text-3);
  font-weight: 600;
}

.reservations-admin__phone {
  color: var(--ht-ink-muted);
  font-size: var(--ht-text-2);
  font-weight: 400;
}

.reservations-admin__call,
.reservations-admin__exclusion {
  margin-left: auto;
}

.reservations-admin__call + .reservations-admin__exclusion {
  margin-left: 0;
}

.reservations-admin__tool {
  font-weight: 500;
}

.reservations-admin__expires {
  display: block;
  margin-top: var(--ht-space-1);
}

.reservations-admin__period {
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}

.reservations-admin__actual {
  color: var(--ht-ink-muted);
}

.reservations-admin__action {
  text-align: right;
}

.reservations-admin__visually-hidden {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}

/* Phone: the heading row stays, each Reservation stacks under it. */
@media (max-width: 720px) {
  .reservations-admin__table :deep(thead) {
    display: none;
  }

  .reservations-admin__table :deep(tbody tr:not(.reservations-admin__group-row)) {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--ht-space-1) var(--ht-space-3);
    padding: var(--ht-space-3);
    border-bottom: var(--ht-line-width) solid var(--ht-line);
  }

  .reservations-admin__table :deep(tbody tr:not(.reservations-admin__group-row) td) {
    padding: 0;
    border: 0;
  }

  .reservations-admin__tool {
    flex-basis: 100%;
  }

  .reservations-admin__table :deep(table),
  .reservations-admin__table :deep(tbody),
  .reservations-admin__group-row,
  .reservations-admin__group-row th {
    display: block;
    width: 100%;
    box-sizing: border-box;
  }

  .reservations-admin__call {
    margin-left: 0;
  }
}
</style>
