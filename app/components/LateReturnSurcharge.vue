<!-- S-10 Settlement (D-67, D-77, D-65, D-48; issue #289). An hourly
  Reservation handed back after its end plus the 10-minute tolerance owes
  every started hour after the end, at most the day rate per started late
  day. The server computes it; the Operator takes it through the Tenant's
  eKasa and attests it here, PIN-gated. Never taken from the deposit
  (FR-20). Settlement waits for it (D-77). Shows only what the server
  confirmed (§7.1); renders nothing for a return that was on time. -->
<script setup lang="ts">
import { sk } from '~/i18n/sk'
import {
  formatDateTime,
  formatLateMinutes,
  formatMoney,
  type MonetaryAmountView,
} from '~/utils/format'
import { getErrorCode } from '~/utils/error-code'
import type { OnSitePaymentMethod } from '~/utils/on-site-payment'

interface StatusView {
  due: {
    lateMinutes: number
    startedHours: number
    amount: MonetaryAmountView
    capped: boolean
  } | null
  current: {
    id: number
    amount: MonetaryAmountView
    method: OnSitePaymentMethod
    attestedAt: string
  } | null
}

const props = defineProps<{ rentalAgreementId: number }>()
// Whether Settlement may go on: no surcharge, or one attested.
const emit = defineEmits<{ status: [value: { blocking: boolean }] }>()

const status = ref<StatusView | null>(null)
const loadState = ref<'loading' | 'loaded' | 'error'>('loading')
const method = ref<OnSitePaymentMethod>('cash')
const showPin = ref(false)
const submitting = ref(false)
const error = ref<string | null>(null)

function report() {
  emit('status', {
    blocking: loadState.value !== 'loaded' || (!!status.value?.due && !status.value.current),
  })
}

async function load() {
  loadState.value = 'loading'
  report()
  try {
    status.value = await $fetch<StatusView>(
      `/api/handover/rental-agreements/${props.rentalAgreementId}/late-return`,
    )
    loadState.value = 'loaded'
  } catch {
    loadState.value = 'error'
  }
  report()
}

watch(() => props.rentalAgreementId, load, { immediate: true })

async function attest(pin: string) {
  submitting.value = true
  error.value = null
  try {
    await $fetch(`/api/handover/rental-agreements/${props.rentalAgreementId}/late-return`, {
      method: 'POST',
      body: { method: method.value, pin },
    })
    showPin.value = false
    await load()
  } catch (err) {
    const code = getErrorCode(err)
    error.value =
      (code ? (sk.errors.operator as Record<string, string>)[code] : undefined) ??
      sk.common.somethingWentWrong
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <section
    v-if="loadState !== 'loaded' || status?.due"
    class="late-return"
    aria-labelledby="late-return-heading"
  >
    <h3 id="late-return-heading">{{ sk.lateReturn.heading }}</h3>
    <p v-if="loadState === 'loading'" aria-busy="true">{{ sk.lateReturn.loading }}</p>
    <div v-else-if="loadState === 'error'" class="late-return__form">
      <AppAlert :message="sk.lateReturn.loadError" />
      <AppButton variant="secondary" size="counter" @click="load">{{
        sk.lateReturn.retryAction
      }}</AppButton>
    </div>
    <template v-else-if="status?.due">
      <p class="late-return__facts">
        {{
          sk.lateReturn.late
            .replace('{late}', formatLateMinutes(status.due.lateMinutes))
            .replace('{hours}', String(status.due.startedHours))
        }}
        <template v-if="status.due.capped"> {{ sk.lateReturn.capped }}</template>
      </p>
      <p v-if="status.current" class="late-return__done" role="status">
        {{
          sk.lateReturn.attested
            .replace('{amount}', formatMoney(status.current.amount))
            .replace('{method}', sk.onSitePayment.methods[status.current.method])
            .replace('{time}', formatDateTime(status.current.attestedAt))
        }}
      </p>
      <form v-else class="late-return__form" @submit.prevent="showPin = true">
        <p class="late-return__due">
          {{ sk.lateReturn.due.replace('{amount}', formatMoney(status.due.amount)) }}
        </p>
        <p class="late-return__hint">{{ sk.onSitePayment.ekasaHint }}</p>
        <fieldset class="late-return__methods">
          <legend>{{ sk.onSitePayment.methodLegend }}</legend>
          <label v-for="option in ['cash', 'card_terminal', 'qr'] as const" :key="option">
            <input v-model="method" type="radio" :value="option" />
            {{ sk.onSitePayment.methods[option] }}
          </label>
        </fieldset>
        <AppAlert :message="error" />
        <AppButton type="submit" variant="primary" size="counter" :pending="submitting">
          {{ sk.lateReturn.attestAction }}
        </AppButton>
        <p class="late-return__hint">{{ sk.lateReturn.requiredHint }}</p>
      </form>
    </template>
    <PinPrompt
      :open="showPin"
      :pending="submitting"
      :pending-label="sk.onSitePayment.submitting"
      @confirm="attest"
      @close="showPin = false"
    />
  </section>
</template>

<style scoped>
.late-return {
  display: flex;
  flex-direction: column;
  gap: var(--ht-space-2);
  padding: var(--ht-space-4);
  margin-bottom: var(--ht-space-4);
  border: var(--ht-line-width) solid var(--ht-warn);
  border-radius: var(--ht-radius-card);
  background: var(--ht-surface);
}

.late-return h3,
.late-return__facts {
  margin: 0;
}

.late-return__due {
  margin: 0;
  font-family: var(--ht-font-money);
  font-size: var(--ht-text-5);
}

.late-return__hint {
  margin: 0;
  color: var(--ht-ink-muted);
  font-size: var(--ht-text-1);
}

.late-return__done {
  margin: 0;
  color: var(--ht-ok);
  font-weight: 600;
}

.late-return__form {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: var(--ht-space-2);
}

.late-return__methods {
  display: flex;
  flex-wrap: wrap;
  gap: var(--ht-space-3);
  border: 0;
  padding: 0;
  margin: 0;
}

.late-return__methods label {
  display: inline-flex;
  align-items: center;
  gap: var(--ht-space-1);
  min-height: var(--ht-hit-min);
}
</style>
