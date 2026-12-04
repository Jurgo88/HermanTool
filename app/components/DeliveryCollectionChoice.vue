<!-- S-03 Dovoz a odvoz (D-66, D-74; issues #217, #268). Delivery and
  Collection are one service for now, to one address. The Customer types the
  address; the server prices it from the road distance and the page shows
  the price, the km and the address the map matched (via `quoted`). When it
  cannot be priced, or the Tenant has no map pricing, the Customer asks to
  be called. This component computes no fee and no distance; it only shapes
  the request (D-25). The address is committed on change (blur or Enter),
  so each keystroke does not ask the map. -->
<script setup lang="ts">
import { sk } from '~/i18n/sk'
import { formatMoney, type MonetaryAmountView } from '~/utils/format'

export interface DeliveryRequestView {
  leg: 'delivery' | 'collection'
  timeWindow: 'morning' | 'afternoon'
  outsideZone: boolean
  municipalityId: number | null
  address: string
}

export interface DeliveryOfferView {
  offered: boolean
  mapPricing: boolean
  perKmRate: MonetaryAmountView | null
  flatFee: MonetaryAmountView | null
  maxDistanceKm: number | null
  originAddress: string | null
}

export interface DeliveryQuoteView {
  fee: MonetaryAmountView | null
  distanceKm: number | null
  destinationLabel: string | null
  problem: { code: string; distanceKm?: number; maxDistanceKm?: number } | null
}

const props = defineProps<{
  offer: DeliveryOfferView
  modelValue: DeliveryRequestView[]
  quoted?: DeliveryQuoteView | null
  disabled?: boolean
  showErrors?: boolean
}>()
const emit = defineEmits<{ 'update:modelValue': [value: DeliveryRequestView[]] }>()

const legs = ['delivery', 'collection'] as const
const requestOf = (leg: DeliveryRequestView['leg']) => props.modelValue.find((r) => r.leg === leg)
const chosen = computed(() => props.modelValue.length > 0)
const address = computed(() => props.modelValue[0]?.address ?? '')
const callMe = computed(() => props.modelValue[0]?.outsideZone ?? false)

function toggle(on: boolean) {
  emit(
    'update:modelValue',
    on
      ? legs.map((leg) => ({
          leg,
          timeWindow: 'morning' as const,
          // Without map pricing the only way is a call (D-74).
          outsideZone: !props.offer.mapPricing,
          municipalityId: null,
          address: '',
        }))
      : [],
  )
}

// Address and call-me belong to the service, so both legs change together.
function updateService(patch: Partial<Pick<DeliveryRequestView, 'address' | 'outsideZone'>>) {
  emit(
    'update:modelValue',
    props.modelValue.map((r) => ({ ...r, ...patch })),
  )
}

function updateWindow(
  leg: DeliveryRequestView['leg'],
  timeWindow: DeliveryRequestView['timeWindow'],
) {
  emit(
    'update:modelValue',
    props.modelValue.map((r) => (r.leg === leg ? { ...r, timeWindow } : r)),
  )
}

function commitAddress(event: Event) {
  const value = (event.target as HTMLInputElement).value
  if (value !== address.value) updateService({ address: value })
}

const termsNote = computed(() => {
  const { perKmRate, flatFee, maxDistanceKm, originAddress, mapPricing } = props.offer
  if (!mapPricing || !perKmRate) return sk.deliveryChoice.phoneOnlyNote
  let note = sk.deliveryChoice.rateNote
    .replace('{rate}', formatMoney(perKmRate))
    .replace('{origin}', originAddress ?? '')
  if (flatFee && flatFee.amount > 0)
    note += ' ' + sk.deliveryChoice.flatFeeNote.replace('{amount}', formatMoney(flatFee))
  if (maxDistanceKm !== null)
    note += ' ' + sk.deliveryChoice.maxDistanceNote.replace('{km}', String(maxDistanceKm))
  return note
})

const status = computed(() => {
  if (!chosen.value || !address.value.trim()) return null
  if (callMe.value) return { tone: 'info', text: sk.deliveryChoice.callMeStatus }
  const q = props.quoted
  if (!q) return null
  if (q.problem) {
    if (q.problem.code === 'DeliveryBeyondMaxDistanceError') {
      return {
        tone: 'problem',
        text: sk.deliveryChoice.beyondMaxDistance
          .replace('{km}', String(q.problem.distanceKm ?? ''))
          .replace('{max}', String(q.problem.maxDistanceKm ?? '')),
      }
    }
    if (q.problem.code === 'DeliveryAddressNotFoundError') {
      return { tone: 'problem', text: sk.deliveryChoice.addressNotFound }
    }
    return { tone: 'problem', text: sk.deliveryChoice.distanceUnavailable }
  }
  if (q.fee && q.distanceKm !== null) {
    return {
      tone: 'info',
      text: sk.deliveryChoice.pricedStatus
        .replace('{address}', q.destinationLabel ?? address.value)
        .replace('{km}', String(q.distanceKm))
        .replace('{amount}', formatMoney(q.fee)),
    }
  }
  return null
})
</script>

<template>
  <section v-if="offer.offered" class="delivery-choice" aria-labelledby="delivery-choice-heading">
    <h3 id="delivery-choice-heading" class="delivery-choice__heading">
      {{ sk.deliveryChoice.heading }}
    </h3>
    <p class="delivery-choice__note">{{ termsNote }}</p>

    <label class="delivery-choice__toggle">
      <input
        type="checkbox"
        :checked="chosen"
        :disabled="disabled"
        @change="toggle(($event.target as HTMLInputElement).checked)"
      />
      <span>{{ sk.deliveryChoice.serviceLabel }}</span>
    </label>

    <fieldset v-if="chosen" class="delivery-choice__details" :disabled="disabled">
      <legend class="delivery-choice__legend">{{ sk.deliveryChoice.heading }}</legend>

      <AppField
        :label="sk.deliveryChoice.addressLabel"
        :hint="callMe ? sk.deliveryChoice.callMeHint : sk.deliveryChoice.addressHint"
        :error="showErrors && !address.trim() ? sk.deliveryChoice.incompleteError : null"
      >
        <template #default="slotProps">
          <input
            :id="slotProps.id"
            type="text"
            autocomplete="street-address"
            maxlength="300"
            :value="address"
            :aria-describedby="slotProps.ariaDescribedby"
            @change="commitAddress"
            @keydown.enter.prevent="commitAddress"
          />
        </template>
      </AppField>

      <p
        v-if="status"
        class="delivery-choice__status"
        :class="{ 'delivery-choice__status--problem': status.tone === 'problem' }"
        role="status"
      >
        {{ status.text }}
      </p>

      <label v-if="offer.mapPricing" class="delivery-choice__toggle">
        <input
          type="checkbox"
          :checked="callMe"
          @change="updateService({ outsideZone: ($event.target as HTMLInputElement).checked })"
        />
        <span>{{ sk.deliveryChoice.callMeLabel }}</span>
      </label>

      <div v-for="leg in legs" :key="leg" class="delivery-choice__leg">
        <span class="delivery-choice__leg-label">{{ sk.deliveryChoice.legs[leg] }}</span>
        <div
          class="delivery-choice__windows"
          role="radiogroup"
          :aria-label="`${sk.deliveryChoice.legs[leg]}: ${sk.deliveryChoice.windowLabel}`"
        >
          <label v-for="window in ['morning', 'afternoon'] as const" :key="window">
            <input
              type="radio"
              :name="`delivery-window-${leg}`"
              :checked="requestOf(leg)?.timeWindow === window"
              @change="updateWindow(leg, window)"
            />
            {{ sk.deliveryChoice.windows[window] }}
          </label>
        </div>
      </div>
    </fieldset>
  </section>
</template>

<style scoped>
.delivery-choice {
  display: flex;
  flex-direction: column;
  gap: var(--ht-space-3);
}

.delivery-choice__heading {
  margin: 0;
  font-size: var(--ht-text-3);
}

.delivery-choice__note {
  margin: 0;
  color: var(--ht-ink-muted);
  font-size: var(--ht-text-2);
}

.delivery-choice__leg {
  display: flex;
  flex-direction: column;
  gap: var(--ht-space-1);
}

.delivery-choice__leg-label {
  font-weight: 600;
}

.delivery-choice__toggle {
  display: flex;
  align-items: center;
  gap: var(--ht-space-2);
  min-height: var(--ht-hit-min);
}

.delivery-choice__details {
  display: flex;
  flex-direction: column;
  gap: var(--ht-space-2);
  margin: 0;
  padding: var(--ht-space-3);
  border: var(--ht-line-width) solid var(--ht-line);
  border-radius: var(--ht-radius-tile);
}

.delivery-choice__legend {
  font-weight: 600;
  padding: 0 var(--ht-space-1);
}

.delivery-choice__status {
  margin: 0;
  font-size: var(--ht-text-2);
}

.delivery-choice__status--problem {
  color: var(--ht-danger);
}

.delivery-choice__windows {
  display: flex;
  gap: var(--ht-space-4);
}

.delivery-choice__windows label {
  display: inline-flex;
  align-items: center;
  gap: var(--ht-space-1);
  min-height: var(--ht-hit-min);
}
</style>
