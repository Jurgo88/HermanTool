<script setup lang="ts">
// S-29 Dovoz a odvoz (D-66, D-74, FR-34, D-48; issues #217, #268). The
// Delivery settings (origin address, per-km rate, optional flat fee,
// maximum distance) and the list of upcoming Deliveries and Collections per
// day. Map-priced services arrive priced; a call-me service is priced here
// after the phone call (km only, once for the service; the server computes
// the fee) and its fee attested when the driver is paid — both PIN-gated.
// Days, fees and totals all come from the server.
import { sk } from '~/i18n/sk'
import {
  formatClockTime,
  formatDateTime,
  formatDay,
  formatMoney,
  type MonetaryAmountView,
} from '~/utils/format'
import { getErrorCode } from '~/utils/error-code'
import { phoneHref } from '~/utils/phone'

definePageMeta({ layout: 'admin' })

interface ZoneView {
  flatFee: MonetaryAmountView | null
  perKmRate: MonetaryAmountView | null
  originAddress: string | null
  maxDistanceKm: number | null
  mapPricing: boolean
}

type PaymentMethod = 'cash' | 'card_terminal' | 'qr'

interface LegView {
  deliveryId: number
  reservationGroupId: number
  leg: 'delivery' | 'collection'
  day: string
  timeWindow: 'morning' | 'afternoon'
  // #285: false while the group still waits for the Customer's confirmation.
  confirmed: boolean
  // D-75: null on legs recorded before D-75 (half-day only).
  requestedTime: string | null
  // D-80 (#321): the phone call in force; the time agreed on it, else as requested.
  phoneConfirmation: { agreedTime: string | null; confirmedAt: string } | null
  effectiveTime: string | null
  outsideZone: boolean
  municipality: string | null
  address: string
  fee: MonetaryAmountView | null
  distanceKm: number | null
  feeAttested: boolean
  feePayment: {
    id: number
    amount: MonetaryAmountView
    method: PaymentMethod
    attestedAt: string
    corrected: boolean
  } | null
  customerName: string | null
  customerPhone: string | null
}

const handleAuthError = useOperatorAuthError()
const requestFetch = useRequestFetch()

const zone = ref<ZoneView | null>(null)
const legs = ref<LegView[]>([])
const times = ref<string[]>([])
const loadError = ref(false)
const actionError = ref<string | null>(null)

const toEuros = (money: MonetaryAmountView | null) => (money ? (money.amount / 100).toFixed(2) : '')
const toCents = (euros: string) =>
  euros.trim() === '' ? null : Math.round(Number(euros.replace(',', '.')) * 100)

const flatFeeEuros = ref('')
const perKmEuros = ref('')
const originAddress = ref('')
const maxDistanceInput = ref('')

async function load() {
  loadError.value = false
  try {
    const [loadedZone, schedule] = await Promise.all([
      requestFetch<ZoneView>('/api/admin/delivery/zone'),
      requestFetch<{ legs: LegView[]; times: string[] }>('/api/admin/delivery/schedule'),
    ])
    zone.value = loadedZone
    legs.value = schedule.legs
    times.value = schedule.times
    flatFeeEuros.value = toEuros(loadedZone.flatFee)
    perKmEuros.value = toEuros(loadedZone.perKmRate)
    originAddress.value = loadedZone.originAddress ?? ''
    maxDistanceInput.value = loadedZone.maxDistanceKm === null ? '' : String(loadedZone.maxDistanceKm)
  } catch (err) {
    if ((await handleAuthError(err)) !== 'unhandled') return
    loadError.value = true
  }
}

await load()

function errorText(err: unknown): string {
  const code = getErrorCode(err)
  return (
    (code ? (sk.errors.operator as Record<string, string>)[code] : undefined) ??
    sk.common.somethingWentWrong
  )
}

const pending = ref<string | null>(null)

async function run(key: string, action: () => Promise<unknown>) {
  pending.value = key
  actionError.value = null
  try {
    await action()
    await load()
  } catch (err) {
    actionError.value = errorText(err)
  } finally {
    pending.value = null
  }
}

const maxDistanceKm = computed(() =>
  maxDistanceInput.value.trim() === '' ? null : Number(maxDistanceInput.value.trim()),
)

const feesValid = computed(
  () =>
    [flatFeeEuros.value, perKmEuros.value].every((v) => {
      if (v.trim() === '') return true
      const n = Number(v.replace(',', '.'))
      return Number.isFinite(n) && n >= 0 && Number.isInteger(Math.round(n * 100))
    }) &&
    (maxDistanceKm.value === null ||
      (Number.isInteger(maxDistanceKm.value) && maxDistanceKm.value >= 1 && maxDistanceKm.value <= 1000)),
)

const saveFees = () =>
  run('fees', () =>
    $fetch<unknown, string>('/api/admin/delivery/fees', {
      method: 'PUT',
      body: {
        flatFeeCents: toCents(flatFeeEuros.value),
        perKmCents: toCents(perKmEuros.value),
        originAddress: originAddress.value.trim() || null,
        maxDistanceKm: maxDistanceKm.value,
      },
    }),
  )

// D-74: offered once the rate and the origin are set (the server decides
// the same; this only words the note).
const offered = computed(() => !!zone.value?.perKmRate && !!zone.value?.originAddress)

// Outside-zone pricing, fee attestation and its correction share one PIN prompt.
const kmInput = ref<Record<number, string>>({})
const methodInput = ref<Record<number, PaymentMethod>>({})
const pinFor = ref<{ kind: 'price' | 'fee' | 'correct'; deliveryId: number } | null>(null)

// #237 (P1): correcting the attestation in force — a new one supersedes it.
const correcting = ref<number | null>(null)
const correctionReason = ref('')

function startCorrection(leg: LegView) {
  if (!leg.feePayment) return
  actionError.value = null
  methodInput.value[leg.deliveryId] = leg.feePayment.method
  kmInput.value[leg.deliveryId] = leg.distanceKm === null ? '' : String(leg.distanceKm)
  correctionReason.value = ''
  correcting.value = leg.deliveryId
}

function feeRequest(deliveryId: number, pin: string, correct: boolean) {
  const method = methodInput.value[deliveryId] ?? 'cash'
  const leg = legs.value.find((l) => l.deliveryId === deliveryId)
  if (!correct || !leg?.feePayment) return { method, pin }
  return {
    method,
    pin,
    correction: {
      supersedesId: leg.feePayment.id,
      reason: correctionReason.value,
      distanceKm: Number(kmInput.value[deliveryId] ?? ''),
    },
  }
}

async function confirmPin(pin: string) {
  const target = pinFor.value
  if (!target) return
  await run(`${target.kind}-${target.deliveryId}`, async () => {
    if (target.kind === 'price') {
      await $fetch<unknown, string>(`/api/admin/delivery/${target.deliveryId}/price`, {
        method: 'POST',
        body: { distanceKm: Number(kmInput.value[target.deliveryId] ?? ''), pin },
      })
      return
    }
    await $fetch<unknown, string>(`/api/admin/delivery/${target.deliveryId}/fee-payment`, {
      method: 'POST',
      body: feeRequest(target.deliveryId, pin, target.kind === 'correct'),
    })
    if (target.kind === 'correct') correcting.value = null
  })
  pinFor.value = null
}

// D-80 (#321): the phone call D-75 asks for. No PIN — not money, not
// evidence; the server attributes it to the signed-in Operator (FR-34).
// '' in the select means "as the Customer requested".
const phoneTime = ref<Record<number, string>>({})
const phoneEditing = ref<number | null>(null)

function startPhoneEdit(leg: LegView) {
  actionError.value = null
  phoneTime.value[leg.deliveryId] = leg.phoneConfirmation?.agreedTime ?? ''
  phoneEditing.value = leg.deliveryId
}

async function confirmByPhone(leg: LegView) {
  const agreedTime = phoneTime.value[leg.deliveryId] || null
  await run(`phone-${leg.deliveryId}`, async () => {
    await $fetch(`/api/admin/delivery/${leg.deliveryId}/phone-confirmation`, {
      method: 'POST',
      body: { agreedTime },
    })
    phoneEditing.value = null
  })
}

function legHeadTime(leg: LegView): string {
  if (!leg.effectiveTime) return sk.adminDelivery.windows[leg.timeWindow]
  const time = formatClockTime(leg.effectiveTime)
  if (leg.phoneConfirmation?.agreedTime)
    return sk.adminDelivery.phone.headAgreed.replace('{time}', time)
  if (leg.phoneConfirmation) return sk.adminDelivery.phone.headConfirmed.replace('{time}', time)
  return sk.adminDelivery.requestedTime.replace('{time}', time)
}

const kmValid = (id: number) => /^\d{1,4}$/.test(kmInput.value[id] ?? '')
const correctionValid = (id: number) => kmValid(id) && correctionReason.value.trim() !== ''
</script>

<template>
  <main class="delivery-admin">
    <h1 class="delivery-admin__title">{{ sk.adminDelivery.title }}</h1>
    <AppAlert v-if="loadError" :message="sk.adminDelivery.loadError" />
    <AppAlert :message="actionError" />

    <section v-if="zone" class="delivery-admin__card" aria-labelledby="delivery-fees-heading">
      <h2 id="delivery-fees-heading">{{ sk.adminDelivery.feesHeading }}</h2>
      <p class="delivery-admin__note">
        {{ offered ? sk.adminDelivery.offeredNote : sk.adminDelivery.notOfferedNote }}
      </p>
      <p v-if="offered && !zone.mapPricing" class="delivery-admin__note">
        {{ sk.adminDelivery.mapPricingOffNote }}
      </p>
      <form class="delivery-admin__row" @submit.prevent="saveFees">
        <AppField :label="sk.adminDelivery.originLabel" :hint="sk.adminDelivery.originHint">
          <template #default="slotProps">
            <input
              :id="slotProps.id"
              v-model="originAddress"
              type="text"
              maxlength="300"
              :aria-describedby="slotProps.ariaDescribedby"
            />
          </template>
        </AppField>
        <AppField :label="sk.adminDelivery.perKmLabel">
          <template #default="slotProps">
            <input :id="slotProps.id" v-model="perKmEuros" type="text" inputmode="decimal" />
          </template>
        </AppField>
        <AppField :label="sk.adminDelivery.maxDistanceLabel" :hint="sk.adminDelivery.maxDistanceHint">
          <template #default="slotProps">
            <input
              :id="slotProps.id"
              v-model="maxDistanceInput"
              type="text"
              inputmode="numeric"
              :aria-describedby="slotProps.ariaDescribedby"
            />
          </template>
        </AppField>
        <AppField :label="sk.adminDelivery.flatFeeLabel" :hint="sk.adminDelivery.flatFeeHint">
          <template #default="slotProps">
            <input
              :id="slotProps.id"
              v-model="flatFeeEuros"
              type="text"
              inputmode="decimal"
              :aria-describedby="slotProps.ariaDescribedby"
            />
          </template>
        </AppField>
        <AppButton type="submit" :pending="pending === 'fees'" :disabled="!feesValid">
          {{ sk.adminDelivery.saveAction }}
        </AppButton>
      </form>
    </section>

    <section class="delivery-admin__card" aria-labelledby="delivery-schedule-heading">
      <h2 id="delivery-schedule-heading">{{ sk.adminDelivery.scheduleHeading }}</h2>
      <p v-if="legs.length === 0" class="delivery-admin__note">
        {{ sk.adminDelivery.scheduleEmpty }}
      </p>
      <ul v-else class="delivery-admin__list">
        <li v-for="leg in legs" :key="leg.deliveryId" class="delivery-admin__leg">
          <p class="delivery-admin__leg-head">
            <strong>{{ formatDay(leg.day) }}</strong>
            ·
            {{ legHeadTime(leg) }}
            · {{ sk.adminDelivery.legs[leg.leg] }}
            <!-- #285: a stored Reservation state (Pending), so a solid chip (FR-28). -->
            <StateChip
              v-if="!leg.confirmed"
              tone="pending"
              :label="sk.adminDelivery.pendingChip"
            />
          </p>
          <p v-if="!leg.confirmed" class="delivery-admin__note">
            {{ sk.adminDelivery.pendingNote }}
          </p>
          <p>
            {{ leg.address }}<template v-if="leg.municipality">, {{ leg.municipality }}</template>
          </p>
          <p v-if="leg.customerName">
            {{ leg.customerName }}
            <a v-if="leg.customerPhone" :href="phoneHref(leg.customerPhone)">{{
              leg.customerPhone
            }}</a>
          </p>
          <!-- D-80 (#321): the phone call that confirms the time (D-75). -->
          <div class="delivery-admin__phone">
            <template v-if="leg.phoneConfirmation">
              <p class="delivery-admin__done">
                {{
                  leg.phoneConfirmation.agreedTime
                    ? sk.adminDelivery.phone.agreed
                        .replace('{time}', formatClockTime(leg.phoneConfirmation.agreedTime))
                        .replace('{when}', formatDateTime(leg.phoneConfirmation.confirmedAt))
                    : sk.adminDelivery.phone.confirmed.replace(
                        '{when}',
                        formatDateTime(leg.phoneConfirmation.confirmedAt),
                      )
                }}
              </p>
              <p
                v-if="leg.phoneConfirmation.agreedTime && leg.requestedTime"
                class="delivery-admin__note"
              >
                {{
                  sk.adminDelivery.phone.originalRequest.replace(
                    '{time}',
                    formatClockTime(leg.requestedTime),
                  )
                }}
              </p>
            </template>
            <p v-else class="delivery-admin__note">{{ sk.adminDelivery.phone.notYet }}</p>
            <form
              v-if="!leg.phoneConfirmation || phoneEditing === leg.deliveryId"
              class="delivery-admin__row"
              @submit.prevent="confirmByPhone(leg)"
            >
              <AppField :label="sk.adminDelivery.phone.timeLabel">
                <template #default="slotProps">
                  <select :id="slotProps.id" v-model="phoneTime[leg.deliveryId]">
                    <option value="">
                      {{
                        leg.requestedTime
                          ? sk.adminDelivery.phone.asRequestedAt.replace(
                              '{time}',
                              formatClockTime(leg.requestedTime),
                            )
                          : sk.adminDelivery.phone.asRequested
                      }}
                    </option>
                    <option v-for="time in times" :key="time" :value="time">
                      {{ formatClockTime(time) }}
                    </option>
                  </select>
                </template>
              </AppField>
              <AppButton
                type="submit"
                variant="secondary"
                :pending="pending === `phone-${leg.deliveryId}`"
              >
                {{ sk.adminDelivery.phone.confirmAction }}
              </AppButton>
            </form>
            <AppButton v-else variant="quiet" @click="startPhoneEdit(leg)">
              {{ sk.adminDelivery.phone.changeAction }}
            </AppButton>
          </div>
          <p v-if="!leg.outsideZone && leg.fee" class="delivery-admin__note">
            {{
              leg.fee.amount === 0
                ? sk.adminDelivery.includedInService
                : leg.distanceKm !== null
                  ? sk.adminDelivery.mapPricedFee
                      .replace('{km}', String(leg.distanceKm))
                      .replace('{amount}', formatMoney(leg.fee))
                  : sk.adminDelivery.inZoneFee.replace('{amount}', formatMoney(leg.fee))
            }}
          </p>

          <template v-if="leg.outsideZone">
            <p class="delivery-admin__note">
              {{
                leg.fee && leg.fee.amount === 0
                  ? sk.adminDelivery.includedInService
                  : leg.fee
                    ? sk.adminDelivery.outsidePriced
                        .replace('{km}', String(leg.distanceKm))
                        .replace('{amount}', formatMoney(leg.fee))
                    : sk.adminDelivery.outsideUnpriced
              }}
            </p>
            <template v-if="leg.feePayment">
              <p class="delivery-admin__done">
                {{
                  sk.adminDelivery.feePaid
                    .replace('{amount}', formatMoney(leg.feePayment.amount))
                    .replace('{method}', sk.onSitePayment.methods[leg.feePayment.method])
                    .replace('{time}', formatDateTime(leg.feePayment.attestedAt))
                }}
              </p>
              <p v-if="leg.feePayment.corrected" class="delivery-admin__note">
                {{ sk.adminDelivery.feeCorrectedNote }}
              </p>
              <AppButton
                v-if="correcting !== leg.deliveryId"
                variant="quiet"
                @click="startCorrection(leg)"
              >
                {{ sk.adminDelivery.correctAction }}
              </AppButton>
              <form
                v-else
                class="delivery-admin__correction"
                @submit.prevent="pinFor = { kind: 'correct', deliveryId: leg.deliveryId }"
              >
                <p class="delivery-admin__note">{{ sk.adminDelivery.correctionHint }}</p>
                <div class="delivery-admin__row">
                  <AppField :label="sk.adminDelivery.methodLabel">
                    <template #default="slotProps">
                      <select :id="slotProps.id" v-model="methodInput[leg.deliveryId]">
                        <option value="cash">{{ sk.onSitePayment.methods.cash }}</option>
                        <option value="card_terminal">
                          {{ sk.onSitePayment.methods.card_terminal }}
                        </option>
                        <option value="qr">{{ sk.onSitePayment.methods.qr }}</option>
                      </select>
                    </template>
                  </AppField>
                  <AppField :label="sk.adminDelivery.kmLabel">
                    <template #default="slotProps">
                      <input
                        :id="slotProps.id"
                        v-model="kmInput[leg.deliveryId]"
                        type="text"
                        inputmode="numeric"
                      />
                    </template>
                  </AppField>
                </div>
                <AppField :label="sk.adminDelivery.correctionReasonLabel">
                  <template #default="slotProps">
                    <input
                      :id="slotProps.id"
                      v-model="correctionReason"
                      type="text"
                      maxlength="300"
                      required
                    />
                  </template>
                </AppField>
                <div class="delivery-admin__row">
                  <AppButton
                    type="submit"
                    :disabled="!correctionValid(leg.deliveryId)"
                    :pending="pending === `correct-${leg.deliveryId}`"
                  >
                    {{ sk.adminDelivery.correctionSubmitAction }}
                  </AppButton>
                  <AppButton variant="quiet" @click="correcting = null">
                    {{ sk.adminDelivery.correctionCancelAction }}
                  </AppButton>
                </div>
              </form>
            </template>
            <template v-else>
              <form
                class="delivery-admin__row"
                @submit.prevent="pinFor = { kind: 'price', deliveryId: leg.deliveryId }"
              >
                <AppField :label="sk.adminDelivery.kmLabel">
                  <template #default="slotProps">
                    <input
                      :id="slotProps.id"
                      v-model="kmInput[leg.deliveryId]"
                      type="text"
                      inputmode="numeric"
                    />
                  </template>
                </AppField>
                <AppButton
                  type="submit"
                  variant="secondary"
                  :disabled="!kmValid(leg.deliveryId)"
                  :pending="pending === `price-${leg.deliveryId}`"
                >
                  {{ sk.adminDelivery.priceAction }}
                </AppButton>
              </form>
              <form
                v-if="leg.fee && leg.fee.amount > 0"
                class="delivery-admin__row"
                @submit.prevent="pinFor = { kind: 'fee', deliveryId: leg.deliveryId }"
              >
                <AppField :label="sk.adminDelivery.methodLabel">
                  <template #default="slotProps">
                    <select :id="slotProps.id" v-model="methodInput[leg.deliveryId]">
                      <option value="cash">{{ sk.onSitePayment.methods.cash }}</option>
                      <option value="card_terminal">
                        {{ sk.onSitePayment.methods.card_terminal }}
                      </option>
                      <option value="qr">{{ sk.onSitePayment.methods.qr }}</option>
                    </select>
                  </template>
                </AppField>
                <AppButton type="submit" :pending="pending === `fee-${leg.deliveryId}`">
                  {{ sk.adminDelivery.attestFeeAction.replace('{amount}', formatMoney(leg.fee)) }}
                </AppButton>
              </form>
            </template>
          </template>
        </li>
      </ul>
      <p class="delivery-admin__note">{{ sk.adminDelivery.handoverNote }}</p>
    </section>

    <PinPrompt
      :open="pinFor !== null"
      :pending="pending !== null"
      @confirm="confirmPin"
      @close="pinFor = null"
    />
  </main>
</template>

<style scoped>
.delivery-admin {
  display: flex;
  flex-direction: column;
  gap: var(--ht-space-4);
  padding: var(--ht-space-5) var(--ht-space-4);
}

.delivery-admin__title {
  margin: 0;
  font-size: var(--ht-text-5);
}

.delivery-admin__card {
  display: flex;
  flex-direction: column;
  gap: var(--ht-space-3);
  padding: var(--ht-space-4);
  background: var(--ht-surface);
  border: var(--ht-line-width) solid var(--ht-line);
  border-radius: var(--ht-radius-card);
}

.delivery-admin__card h2 {
  margin: 0;
  font-size: var(--ht-text-4);
}

.delivery-admin__note {
  margin: 0;
  color: var(--ht-ink-muted);
  font-size: var(--ht-text-2);
}

.delivery-admin__row {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  gap: var(--ht-space-3);
}

.delivery-admin__list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: var(--ht-space-3);
}

.delivery-admin__leg {
  display: flex;
  flex-direction: column;
  gap: var(--ht-space-1);
  padding-top: var(--ht-space-3);
  border-top: var(--ht-line-width) solid var(--ht-line);
}

.delivery-admin__leg p {
  margin: 0;
}

.delivery-admin__correction {
  display: flex;
  flex-direction: column;
  gap: var(--ht-space-2);
}

.delivery-admin__phone {
  display: flex;
  flex-direction: column;
  gap: var(--ht-space-2);
  padding: var(--ht-space-2) 0;
}

.delivery-admin__phone p {
  margin: 0;
}

.delivery-admin__done {
  color: var(--ht-ok);
  font-weight: 600;
}
</style>
