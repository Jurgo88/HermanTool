<script setup lang="ts">
// S-30 Rezervácie: read-only list of Reservations grouped by
// ReservationGroup (D-13) — one Customer, one payment, one row per
// Reservation because each owns its RentalPeriod. Two clocks per row
// (TwoClockRow, C-16): the stored commercial state as a solid StateChip
// (FR-28) and the physical side derived from the RentalAgreement. No
// actions here beyond pointing at the counter; cancelling waits on OQ #1.
// Days and states come from the server; the filter lives in the URL.
import { sk } from '~/i18n/sk'
import { formatDateTime, formatDay, formatRentalPeriod } from '~/utils/format'
import { getErrorCode } from '~/utils/error-code'
import { phoneHref } from '~/utils/phone'
import {
  ALL_STATES,
  filterFromQuery,
  filterToQuery,
  type ReservationListFilter,
  type ReservationStateView,
} from '~/utils/reservation-list-filter'

definePageMeta({ layout: 'admin' })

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
}

interface ListView {
  today: string
  fromDay: string
  toDay: string
  truncated: boolean
  groups: GroupView[]
}

const MAX_ROWS = 500

const nuxtApp = useNuxtApp()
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
    if ((err as { statusCode?: number })?.statusCode === 401) {
      await nuxtApp.runWithContext(() =>
        navigateTo(`/login?redirect=${encodeURIComponent(route.fullPath)}`),
      )
      return
    }
    errorMessage.value = errorText(err)
    status.value = 'error'
  }
}

await load()

watch(
  () => route.query,
  (query) => {
    Object.assign(form, filterFromQuery(query))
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
  router.replace({ query: next })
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

const rowCount = computed(
  () => list.value?.groups.reduce((sum, g) => sum + g.reservations.length, 0) ?? 0,
)
</script>

<template>
  <div class="reservations-admin">
    <h1 class="reservations-admin__title">{{ sk.adminReservations.title }}</h1>

    <section class="reservations-admin__card" aria-labelledby="reservations-filter-heading">
      <h2 id="reservations-filter-heading">{{ sk.adminReservations.filtersHeading }}</h2>
      <form class="reservations-admin__filters" @submit.prevent="apply">
        <AppField :label="sk.adminReservations.windowLabel">
          <template #default="slotProps">
            <select :id="slotProps.id" v-model="form.window">
              <option value="upcoming">{{ sk.adminReservations.windows.upcoming }}</option>
              <option value="current">{{ sk.adminReservations.windows.current }}</option>
              <option value="custom">{{ sk.adminReservations.windows.custom }}</option>
            </select>
          </template>
        </AppField>
        <template v-if="form.window === 'custom'">
          <AppField :label="sk.adminReservations.fromLabel">
            <template #default="slotProps">
              <input :id="slotProps.id" v-model="form.from" type="date" required />
            </template>
          </AppField>
          <AppField :label="sk.adminReservations.toLabel">
            <template #default="slotProps">
              <input :id="slotProps.id" v-model="form.to" type="date" required />
            </template>
          </AppField>
        </template>
        <AppField :label="sk.adminReservations.searchLabel">
          <template #default="slotProps">
            <input :id="slotProps.id" v-model="form.q" type="search" maxlength="100" />
          </template>
        </AppField>
        <fieldset class="reservations-admin__states">
          <legend>{{ sk.adminReservations.statesLabel }}</legend>
          <label v-for="state in ALL_STATES" :key="state" class="reservations-admin__state">
            <input
              type="checkbox"
              :checked="form.states.includes(state)"
              @change="toggleState(state, ($event.target as HTMLInputElement).checked)"
            />
            {{ sk.adminReservations.states[state] }}
          </label>
        </fieldset>
        <AppButton type="submit" :pending="status === 'loading'">
          {{ sk.adminReservations.applyAction }}
        </AppButton>
      </form>
    </section>

    <section class="reservations-admin__card" aria-live="polite">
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
        </p>
        <AppAlert
          v-if="list.truncated"
          variant="warn"
          :message="sk.adminReservations.truncated.replace('{count}', String(MAX_ROWS))"
        />
        <EmptyState v-if="rowCount === 0" :message="sk.adminReservations.empty" />

        <ul v-else class="reservations-admin__groups">
          <li
            v-for="group in list.groups"
            :key="group.reservationGroupId"
            class="reservations-admin__group"
          >
            <p class="reservations-admin__group-head">
              <strong>{{ customerLabel(group) }}</strong>
              <a v-if="group.customer?.phone" :href="phoneHref(group.customer.phone)">{{
                sk.adminReservations.callCustomerAction.replace('{phone}', group.customer.phone)
              }}</a>
              <span class="reservations-admin__note">
                · {{ sk.adminReservations.paymentMethods[group.paymentMethod] }}
              </span>
              <StateChip
                v-if="group.hasDelivery"
                tone="neutral"
                :label="sk.adminReservations.deliveryBadge"
              />
            </p>

            <TwoClockRow
              v-for="entry in group.reservations"
              :key="entry.reservationId"
              :title="entry.assetTypeName"
              :expected-label="sk.adminReservations.expectedLabel"
              :expected-value="formatRentalPeriod(entry.period)"
              :actual-label="sk.adminReservations.actualLabel"
              :actual-value="sk.adminReservations.possession[entry.possession]"
            >
              <div class="reservations-admin__entry-extra">
                <StateChip
                  :tone="stateTone(entry.state)"
                  :label="sk.adminReservations.states[entry.state]"
                />
                <span v-if="entry.pendingExpiresAt" class="reservations-admin__note">
                  {{
                    sk.adminReservations.pendingUntil.replace(
                      '{time}',
                      formatDateTime(entry.pendingExpiresAt),
                    )
                  }}
                </span>
                <NuxtLink v-if="entry.pickupToday" to="/admin/counter">
                  {{ sk.adminReservations.handOverAction }}
                </NuxtLink>
              </div>
            </TwoClockRow>
          </li>
        </ul>
      </template>

      <p v-else-if="status === 'loading'" aria-busy="true">{{ sk.adminReservations.loading }}</p>
    </section>
  </div>
</template>

<style scoped>
.reservations-admin {
  display: flex;
  flex-direction: column;
  gap: var(--ht-space-4);
  padding: var(--ht-space-5) var(--ht-space-4);
}

.reservations-admin__title {
  margin: 0;
  font-size: var(--ht-text-5);
}

.reservations-admin__card {
  display: flex;
  flex-direction: column;
  gap: var(--ht-space-3);
  padding: var(--ht-space-4);
  background: var(--ht-surface);
  border: var(--ht-line-width) solid var(--ht-line);
  border-radius: var(--ht-radius-card);
}

.reservations-admin__card h2 {
  margin: 0;
  font-size: var(--ht-text-4);
}

.reservations-admin__filters {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  gap: var(--ht-space-3);
}

.reservations-admin__states {
  display: flex;
  flex-wrap: wrap;
  gap: var(--ht-space-3);
  margin: 0;
  padding: 0;
  border: 0;
}

.reservations-admin__states legend {
  padding: 0;
  margin-bottom: var(--ht-space-1);
  font-size: var(--ht-text-2);
}

.reservations-admin__state {
  display: inline-flex;
  align-items: center;
  gap: var(--ht-space-1);
}

.reservations-admin__note {
  margin: 0;
  color: var(--ht-ink-muted);
  font-size: var(--ht-text-2);
}

.reservations-admin__groups {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: var(--ht-space-4);
}

.reservations-admin__group {
  display: flex;
  flex-direction: column;
  gap: var(--ht-space-2);
  padding-top: var(--ht-space-3);
  border-top: var(--ht-line-width) solid var(--ht-line);
}

.reservations-admin__group-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--ht-space-2);
  margin: 0;
}

.reservations-admin__entry-extra {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--ht-space-2);
}
</style>
