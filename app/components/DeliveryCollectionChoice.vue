<!-- S-03 Dovoz a odvoz (D-66, D-74; issues #217, #268). Delivery and
  Collection are one service for now, to one address. The Customer types the
  address; the server prices it from the road distance and the page shows
  the price, the km and the address the map matched (via `quoted`). When it
  cannot be priced, or the Tenant has no map pricing, the Customer asks to
  be called. This component computes no fee and no distance; it only shapes
  the request (D-25). The address is committed on change (blur or Enter),
  so each keystroke does not ask the map for a price. While typing, the
  server suggests full addresses (#271), debounced, from 3 characters. -->
<script setup lang="ts">
import { sk } from '~/i18n/sk'
import { formatMoney, type MonetaryAmountView } from '~/utils/format'
import { inlineCompletion } from '~/utils/address-completion'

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
  originPosition?: { lon: number; lat: number } | null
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

// What the field shows. Kept apart from the committed address, so a
// re-render (suggestions arriving) never puts back the last committed value
// over what is being typed.
const draft = ref(address.value)
watch(address, (value) => {
  draft.value = value
})

function commitValue(value: string) {
  closeSuggestions()
  draft.value = value
  if (value !== address.value) updateService({ address: value })
}

// #271, #274: address suggestions (an ARIA combobox with inline
// completion). The server holds the maps key; stale answers are dropped by
// a request counter. The best suggestion that continues the typed text is
// filled into the field with the added part selected: typing on replaces
// it, Tab / Enter / → accept it, Escape removes it. Deleting never
// re-completes, so Backspace always works.
const addressInput = ref<HTMLInputElement | null>(null)
const listId = useId()
const suggestions = ref<string[]>([])
const activeIndex = ref(-1)
const listOpen = computed(() => suggestions.value.length > 0)
let debounce: ReturnType<typeof setTimeout> | null = null
let requestCounter = 0
// What the Customer actually typed, before any completion was added.
let typedText = ''
let lastWasDeletion = false

function closeSuggestions() {
  if (debounce) clearTimeout(debounce)
  requestCounter++
  suggestions.value = []
  activeIndex.value = -1
}

async function completeInline(input: HTMLInputElement, found: string[]) {
  // Only while the field still holds exactly what was typed, with the
  // caret at its end, and the last edit added text.
  if (lastWasDeletion || input.value !== typedText) return
  if (input.selectionStart !== typedText.length || input.selectionEnd !== typedText.length) return
  const completion = inlineCompletion(typedText, found)
  if (!completion) return
  activeIndex.value = found.indexOf(completion)
  draft.value = completion
  await nextTick()
  input.value = completion
  input.setSelectionRange(typedText.length, completion.length)
}

function onTyping(event: Event) {
  const input = event.target as HTMLInputElement
  typedText = input.value
  draft.value = input.value
  lastWasDeletion = ((event as InputEvent).inputType ?? '').startsWith('delete')
  const text = input.value.trim()
  if (debounce) clearTimeout(debounce)
  if (!props.offer.mapPricing || callMe.value || text.length < 3) {
    suggestions.value = []
    activeIndex.value = -1
    return
  }
  // #276: complete at once from the suggestions already shown while the
  // typing still agrees with one of them; fresh ones follow.
  void completeInline(input, suggestions.value)
  const position = props.offer.originPosition
  debounce = setTimeout(async () => {
    const mine = ++requestCounter
    try {
      const { suggestions: found } = await $fetch<{ suggestions: string[] }>(
        '/api/public/address-suggestions',
        { query: position ? { q: text, near: `${position.lon},${position.lat}` } : { q: text } },
      )
      if (mine !== requestCounter) return
      suggestions.value = found
      activeIndex.value = -1
      if (addressInput.value) await completeInline(addressInput.value, found)
    } catch {
      if (mine === requestCounter) suggestions.value = []
    }
  }, 150)
}

function showOption(index: number) {
  activeIndex.value = index
  draft.value = suggestions.value[index]!
}

function onKeydown(event: KeyboardEvent) {
  const input = event.target as HTMLInputElement
  const hasCompletion =
    input.selectionStart !== input.selectionEnd && input.selectionEnd === input.value.length
  if (event.key === 'ArrowDown' && listOpen.value) {
    event.preventDefault()
    showOption((activeIndex.value + 1) % suggestions.value.length)
  } else if (event.key === 'ArrowUp' && listOpen.value) {
    event.preventDefault()
    showOption(activeIndex.value <= 0 ? suggestions.value.length - 1 : activeIndex.value - 1)
  } else if (event.key === 'ArrowRight' && hasCompletion) {
    // Accept the completion and leave the caret at its end.
    event.preventDefault()
    input.setSelectionRange(input.value.length, input.value.length)
    typedText = input.value
  } else if (event.key === 'Escape' && (listOpen.value || hasCompletion)) {
    event.preventDefault()
    draft.value = typedText
    input.value = typedText
    closeSuggestions()
  } else if (event.key === 'Enter') {
    event.preventDefault()
    commitValue(input.value)
  }
}

function pick(suggestion: string) {
  commitValue(suggestion)
}

onBeforeUnmount(closeSuggestions)

const termsNote = computed(() => {
  const { perKmRate, flatFee, maxDistanceKm, originAddress, mapPricing } = props.offer
  if (!perKmRate) return sk.deliveryChoice.phoneOnlyNote
  let note = sk.deliveryChoice.rateNote
    .replace('{rate}', formatMoney(perKmRate))
    .replace('{origin}', originAddress ?? '')
  if (flatFee && flatFee.amount > 0)
    note += ' ' + sk.deliveryChoice.flatFeeNote.replace('{amount}', formatMoney(flatFee))
  if (maxDistanceKm !== null)
    note += ' ' + sk.deliveryChoice.maxDistanceNote.replace('{km}', String(maxDistanceKm))
  // Without the map the rate still stands; the km are agreed by phone.
  if (!mapPricing) note += ' ' + sk.deliveryChoice.phoneConfirmNote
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
          <div class="delivery-choice__combobox">
            <input
              :id="slotProps.id"
              ref="addressInput"
              type="text"
              role="combobox"
              autocomplete="off"
              aria-autocomplete="both"
              :aria-expanded="listOpen ? 'true' : 'false'"
              :aria-controls="listId"
              :aria-activedescendant="activeIndex >= 0 ? `${listId}-${activeIndex}` : undefined"
              maxlength="300"
              :value="draft"
              :aria-describedby="slotProps.ariaDescribedby"
              @input="onTyping"
              @change="commitValue(($event.target as HTMLInputElement).value)"
              @keydown="onKeydown"
              @blur="closeSuggestions"
            />
            <ul
              v-show="listOpen"
              :id="listId"
              role="listbox"
              class="delivery-choice__suggestions"
              :aria-label="sk.deliveryChoice.suggestionsLabel"
            >
              <li
                v-for="(suggestion, index) in suggestions"
                :id="`${listId}-${index}`"
                :key="suggestion"
                role="option"
                class="delivery-choice__suggestion"
                :class="{ 'delivery-choice__suggestion--active': index === activeIndex }"
                :aria-selected="index === activeIndex ? 'true' : 'false'"
                @mousedown.prevent="pick(suggestion)"
              >
                {{ suggestion }}
              </li>
            </ul>
          </div>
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

.delivery-choice__combobox {
  position: relative;
}

/* The wrapper must not narrow the field AppField lays out full width. */
.delivery-choice__combobox > input {
  width: 100%;
  box-sizing: border-box;
}

.delivery-choice__suggestions {
  position: absolute;
  inset-inline: 0;
  top: 100%;
  z-index: 10;
  margin: var(--ht-space-1) 0 0;
  padding: var(--ht-space-1) 0;
  list-style: none;
  background: var(--ht-surface);
  border: var(--ht-line-width) solid var(--ht-line);
  border-radius: var(--ht-radius-tile);
  box-shadow: var(--ht-shadow-raised);
}

.delivery-choice__suggestion {
  padding: var(--ht-space-2) var(--ht-space-3);
  min-height: var(--ht-hit-min);
  display: flex;
  align-items: center;
  cursor: pointer;
}

.delivery-choice__suggestion--active,
.delivery-choice__suggestion:hover {
  background: var(--ht-surface-sunk);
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
