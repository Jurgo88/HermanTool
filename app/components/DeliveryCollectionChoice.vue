<!-- S-03 Dovoz a odvoz (D-66, D-74; issues #217, #268). Delivery and
  Collection are one service for now, to one address. The Customer types the
  address; the server prices it from the road distance and the page shows
  the price, the km and the address the map matched (via `quoted`). When it
  cannot be priced, or the Tenant has no map pricing, the Customer asks to
  be called. This component computes no fee and no distance; it only shapes
  the request (D-25). The address is committed on change (blur or Enter),
  so each keystroke does not ask the map for a price. While typing, the
  server suggests full addresses (#271), debounced, from 3 characters.
  D-75 (#282): each leg asks for a requested time from the server's list
  (08:00–17:00, 30-minute steps); the Operator confirms it by phone. -->
<script setup lang="ts">
import { sk } from '~/i18n/sk'
import { formatClockTime, formatMoney, type MonetaryAmountView } from '~/utils/format'
import { inlineCompletion } from '~/utils/address-completion'

export interface DeliveryRequestView {
  leg: 'delivery' | 'collection'
  // D-75: "HH:MM" from the offer's deliveryTimes; null until chosen.
  requestedTime: string | null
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
  // D-75: the requested times offered, from the server.
  deliveryTimes?: string[]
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
  // D-82: the signed-in person's saved addresses, offered as one tap each.
  savedAddresses?: { id: number; label: string; address: string }[]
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
          requestedTime: null,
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

function updateTime(leg: DeliveryRequestView['leg'], value: string) {
  const requestedTime = value === '' ? null : value
  emit(
    'update:modelValue',
    props.modelValue.map((r) => (r.leg === leg ? { ...r, requestedTime } : r)),
  )
}

const deliveryTimes = computed(() => props.offer.deliveryTimes ?? [])
const timeFieldId = useId()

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
  <!-- The page gives the heading (checkout step 3); the section is named by it. -->
  <section v-if="offer.offered" class="delivery-choice" :aria-label="sk.deliveryChoice.heading">
    <label class="delivery-choice__tile" :class="{ 'delivery-choice__tile--chosen': chosen }">
      <input
        class="delivery-choice__tile-input"
        type="checkbox"
        :checked="chosen"
        :disabled="disabled"
        @change="toggle(($event.target as HTMLInputElement).checked)"
      />
      <span class="delivery-choice__tile-icon" aria-hidden="true">
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="1.8"
          stroke-linecap="round"
          stroke-linejoin="round"
        >
          <path d="M3 6h11v10H3z" />
          <path d="M14 9h4l3 3v4h-7" />
          <circle cx="7" cy="17.5" r="1.8" />
          <circle cx="17" cy="17.5" r="1.8" />
        </svg>
      </span>
      <span class="delivery-choice__tile-text">
        <span class="delivery-choice__tile-title">{{ sk.deliveryChoice.serviceLabel }}</span>
        <span class="delivery-choice__tile-lead">{{ termsNote }}</span>
      </span>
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

      <div v-if="savedAddresses && savedAddresses.length > 0" class="delivery-choice__saved">
        <span class="delivery-choice__saved-label">{{
          sk.customerProfile.checkout.savedAddressesLabel
        }}</span>
        <button
          v-for="saved in savedAddresses"
          :key="saved.id"
          type="button"
          class="delivery-choice__saved-chip"
          :aria-pressed="address === saved.address"
          @click="commitValue(saved.address)"
        >
          {{ saved.label || saved.address }}
        </button>
      </div>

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

      <div class="delivery-choice__legs">
        <div v-for="leg in legs" :key="leg" class="delivery-choice__leg">
          <label :for="`${timeFieldId}-${leg}`" class="delivery-choice__leg-label">
            {{ sk.deliveryChoice.legs[leg] }}
          </label>
          <span class="delivery-choice__leg-when">{{ sk.deliveryChoice.legDays[leg] }}</span>
          <select
            :id="`${timeFieldId}-${leg}`"
            class="delivery-choice__time"
            :class="{
              'delivery-choice__time--missing': showErrors && !requestOf(leg)?.requestedTime,
            }"
            :value="requestOf(leg)?.requestedTime ?? ''"
            :aria-invalid="showErrors && !requestOf(leg)?.requestedTime ? 'true' : undefined"
            @change="updateTime(leg, ($event.target as HTMLSelectElement).value)"
          >
            <option value="" disabled>{{ sk.deliveryChoice.timePlaceholder }}</option>
            <option v-for="time in deliveryTimes" :key="time" :value="time">
              {{ formatClockTime(time) }}
            </option>
          </select>
          <p
            v-if="showErrors && !requestOf(leg)?.requestedTime"
            class="delivery-choice__status delivery-choice__status--problem"
            role="alert"
          >
            {{ sk.deliveryChoice.timeRequiredError }}
          </p>
        </div>
      </div>
      <p class="delivery-choice__note">{{ sk.deliveryChoice.timeNote }}</p>
    </fieldset>
  </section>
</template>

<style scoped>
.delivery-choice {
  display: flex;
  flex-direction: column;
  gap: var(--ht-space-3);
}

.delivery-choice__note {
  margin: 0;
  color: var(--ht-ink-muted);
  font-size: var(--ht-text-2);
}

.delivery-choice__tile {
  display: flex;
  align-items: center;
  gap: var(--ht-space-3);
  padding: var(--ht-space-3) var(--ht-space-4);
  border: 2px solid var(--ht-line);
  border-radius: var(--ht-radius-card);
  background: var(--ht-surface);
  cursor: pointer;
  transition:
    background-color var(--ht-motion),
    border-color var(--ht-motion);
}

@media (hover: hover) {
  .delivery-choice__tile:hover {
    border-color: var(--ht-brand);
  }
}

.delivery-choice__tile--chosen {
  border-color: var(--ht-brand);
  background: var(--ht-brand-tint);
}

.delivery-choice__tile:focus-within {
  outline: 3px solid var(--ht-signal-deep);
  outline-offset: 2px;
}

.delivery-choice__tile-input {
  flex: none;
  width: var(--ht-space-5);
  height: var(--ht-space-5);
  margin: 0;
  accent-color: var(--ht-brand);
}

.delivery-choice__tile-icon {
  display: inline-flex;
  flex: none;
  align-items: center;
  justify-content: center;
  width: var(--ht-hit-min);
  height: var(--ht-hit-min);
  border-radius: var(--ht-radius-tile);
  background: var(--ht-surface-sunk);
  color: var(--ht-brand);
}

.delivery-choice__tile-icon svg {
  width: var(--ht-space-6);
  height: var(--ht-space-6);
}

.delivery-choice__tile--chosen .delivery-choice__tile-icon {
  background: var(--ht-surface);
}

.delivery-choice__tile-text {
  display: flex;
  flex-direction: column;
  gap: var(--ht-space-1);
}

.delivery-choice__tile-title {
  font-weight: 700;
  font-size: var(--ht-text-3);
}

.delivery-choice__tile-lead {
  color: var(--ht-ink-muted);
  font-size: var(--ht-text-2);
}

.delivery-choice__legs {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(12rem, 1fr));
  gap: var(--ht-space-3);
}

.delivery-choice__leg {
  display: flex;
  flex-direction: column;
  gap: var(--ht-space-1);
  padding: var(--ht-space-3);
  border-radius: var(--ht-radius-tile);
  background: var(--ht-surface-sunk);
}

.delivery-choice__leg-label {
  font-weight: 700;
}

.delivery-choice__leg-when {
  color: var(--ht-ink-muted);
  font-size: var(--ht-text-2);
}

.delivery-choice__time {
  min-height: var(--ht-hit-min);
  margin-top: var(--ht-space-1);
}

.delivery-choice__time--missing {
  border-color: var(--ht-danger);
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

.delivery-choice__saved {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--ht-space-2);
}

.delivery-choice__saved-label {
  color: var(--ht-ink-muted);
  font-size: var(--ht-text-2);
}

.delivery-choice__saved-chip {
  min-height: var(--ht-hit-min);
  padding: 0 var(--ht-space-3);
  border: 1px solid var(--ht-line-strong);
  border-radius: var(--ht-radius-pill);
  background: var(--ht-surface);
  color: var(--ht-ink);
  font: inherit;
  font-size: var(--ht-text-2);
  cursor: pointer;
}

.delivery-choice__saved-chip[aria-pressed='true'] {
  border-color: var(--ht-brand);
  color: var(--ht-brand-deep);
  font-weight: 600;
}
</style>
