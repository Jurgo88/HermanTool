<!-- C-33 (D-88, W9, FR-25, FR-26, FR-27; S-19 Kusy; #353). The units of one
  AssetType, inside its Náradie detail: each unit with its tag code and how
  it stands, adding units by count, and W9's three steps for new ones —
  print, stick, confirm. Registration never makes a unit rentable; the
  Operator's "Nalepené" does (markAssetRentable). A unit registered by
  mistake can be cancelled while it has never been in service (ConfirmAction).
  Every count and state comes from the server; nothing here decides one.
  QR images are drawn here (`qrcode`): a tag code is opaque and carries no
  secret. Only the A4 sheet prints. -->
<script setup lang="ts">
import QRCode from 'qrcode'
import { sk } from '~/i18n/sk'
import { formatCount } from '~/utils/format'
import { getErrorCode } from '~/utils/error-code'
import type { AssetTagSheetEntry } from '~/components/AssetTagSheet.vue'

type AssetStatusView = 'rentable' | 'in_possession' | 'under_inspection' | 'unavailable' | 'retired'

interface UnitRef {
  assetId: number
  assetTypeId: number
  tagCode: string
}

interface TaggedUnit extends UnitRef {
  status: AssetStatusView
}

interface PendingUnit extends UnitRef {
  neverActivated: boolean
}

type UnitState = 'toLabel' | Exclude<AssetStatusView, 'retired'>

const props = defineProps<{
  assetTypeId: number
  assetTypeName: string
  // D-88 (#354): units just registered from "+ Pridať náradie" — print
  // their labels as soon as the tab opens.
  printOnOpen?: boolean
}>()

const emit = defineEmits<{ change: [count: number] }>()

const handleAuthError = useOperatorAuthError()
const requestFetch = useRequestFetch()

const tagged = ref<TaggedUnit[]>([])
const pending = ref<PendingUnit[]>([])
const status = ref<'loading' | 'loaded' | 'error'>('loading')
const errorCode = ref<string | null>(null)
const busy = ref<string | null>(null)
const quantity = ref(1)

async function onError(err: unknown) {
  if ((await handleAuthError(err)) !== 'unhandled') return
  errorCode.value = getErrorCode(err) ?? 'UNKNOWN'
}

async function load() {
  try {
    const [allTagged, allPending] = await Promise.all([
      requestFetch<TaggedUnit[]>('/api/asset-registry/assets/tagged'),
      requestFetch<PendingUnit[]>('/api/asset-registry/assets/pending-activation'),
    ])
    tagged.value = allTagged.filter((unit) => unit.assetTypeId === props.assetTypeId)
    pending.value = allPending.filter((unit) => unit.assetTypeId === props.assetTypeId)
    status.value = 'loaded'
  } catch (err: unknown) {
    status.value = 'error'
    await onError(err)
  }
}

const toLabelIds = computed(
  () => new Set(pending.value.filter((unit) => unit.neverActivated).map((unit) => unit.assetId)),
)
const toLabel = computed(() => tagged.value.filter((unit) => toLabelIds.value.has(unit.assetId)))

function stateOf(unit: TaggedUnit): UnitState {
  if (toLabelIds.value.has(unit.assetId)) return 'toLabel'
  return unit.status as UnitState
}

// D-91: the design's pills — a wash with its ink, the words carry the state.
function pillTone(state: UnitState): 'ok' | 'info' | 'neutral' {
  if (state === 'rentable') return 'ok'
  if (state === 'in_possession' || state === 'under_inspection') return 'info'
  return 'neutral'
}

function stateLabel(state: UnitState): string {
  return state === 'toLabel'
    ? sk.adminAssetRegistry.toLabelStatus
    : sk.adminAssetRegistry.assetStatus[state]
}

watch(
  () => tagged.value.length,
  (count) => emit('change', count),
)

// --- Printing ---

const sheetEntries = ref<AssetTagSheetEntry[]>([])

// Q-level error correction: a label on a tool gets scuffed and greasy.
async function printUnits(units: UnitRef[], busyKey: string) {
  if (units.length === 0) return
  errorCode.value = null
  busy.value = busyKey
  try {
    sheetEntries.value = await Promise.all(
      units.map(async (unit) => ({
        assetId: unit.assetId,
        tagCode: unit.tagCode,
        assetTypeName: props.assetTypeName,
        qrDataUrl: await QRCode.toDataURL(unit.tagCode, {
          margin: 1,
          width: 300,
          errorCorrectionLevel: 'Q',
        }),
      })),
    )
    await nextTick()
    window.print()
  } finally {
    busy.value = null
  }
}

// --- Adding units (W9 step 1) ---

async function register() {
  errorCode.value = null
  busy.value = 'register'
  try {
    await $fetch<{ units: UnitRef[] }>('/api/asset-registry/bulk-register', {
      method: 'POST',
      body: { csv: `${props.assetTypeId},${quantity.value}` },
    })
    quantity.value = 1
    await load()
  } catch (err: unknown) {
    await onError(err)
  } finally {
    busy.value = null
  }
}

// --- W9 step 3: the label is on, the unit becomes Rentable. One request
// per unit, so a failure part-way leaves the rest as they were, visible.

async function makeRentable(units: UnitRef[], busyKey: string) {
  errorCode.value = null
  busy.value = busyKey
  try {
    for (const unit of units) {
      await $fetch(`/api/asset-registry/assets/${unit.assetId}/mark-rentable`, { method: 'POST' })
    }
  } catch (err: unknown) {
    await onError(err)
  } finally {
    busy.value = null
    await load()
  }
}

const cancelTarget = ref<TaggedUnit | null>(null)

async function confirmCancel() {
  const unit = cancelTarget.value
  if (!unit) return
  errorCode.value = null
  busy.value = 'cancel'
  try {
    await $fetch(`/api/asset-registry/assets/${unit.assetId}/cancel-registration`, {
      method: 'POST',
    })
  } catch (err: unknown) {
    await onError(err)
  } finally {
    cancelTarget.value = null
    busy.value = null
    await load()
  }
}

await load()

onMounted(() => {
  emit('change', tagged.value.length)
  if (props.printOnOpen && toLabel.value.length > 0) {
    void printUnits(toLabel.value, 'print-labels')
  }
})
</script>

<template>
  <div class="asset-type-units">
    <!-- D-93: one card — the count and adding in its head, the units, and
      W9's next step at its foot only when a label waits. -->
    <section class="asset-type-units__screen" aria-labelledby="asset-type-units-heading">
      <header class="asset-type-units__head">
        <h2 id="asset-type-units-heading" class="asset-type-units__heading">
          {{ sk.adminAssetTypeUnits.heading.replace('{count}', String(tagged.length)) }}
        </h2>
        <form class="asset-type-units__add" @submit.prevent="register">
          <label for="asset-type-units-quantity" class="asset-type-units__add-label">{{
            sk.adminAssetTypeUnits.quantityLabel
          }}</label>
          <QuantityStepper
            id="asset-type-units-quantity"
            v-model="quantity"
            :min="1"
            :max="50"
            :decrease-label="sk.adminAssetRegistry.quantityDecrease"
            :increase-label="sk.adminAssetRegistry.quantityIncrease"
          />
          <AppButton
            type="submit"
            variant="secondary"
            :disabled="busy !== null"
            :pending="busy === 'register'"
          >
            {{ sk.adminAssetTypeUnits.addAction.replace('{count}', String(quantity)) }}
          </AppButton>
        </form>
      </header>

      <AppAlert v-if="errorCode" :code="errorCode" />

      <p v-if="status === 'loading'" class="asset-type-units__muted">
        {{ sk.adminAssetTypeUnits.loading }}
      </p>
      <p v-else-if="status === 'loaded' && tagged.length === 0" class="asset-type-units__empty">
        {{ sk.adminAssetTypeUnits.empty }}
      </p>
      <ul v-else class="asset-type-units__list">
        <li v-for="unit in tagged" :key="unit.assetId" class="asset-type-units__unit">
          <svg
            class="asset-type-units__qr"
            width="32"
            height="32"
            viewBox="0 0 40 40"
            aria-hidden="true"
          >
            <path
              d="M4 4h12v12H4zM24 4h12v12H24zM4 24h12v12H4zM8 8h4v4H8zM28 8h4v4h-4zM8 28h4v4H8zM24 24h4v4h-4zM32 24h4v4h-4zM28 28h4v4h-4zM24 32h4v4h-4zM32 32h4v4h-4z"
              fill="currentColor"
            />
          </svg>
          <span class="asset-type-units__code">{{ unit.tagCode }}</span>
          <span class="asset-type-units__state">
            <span
              :class="`asset-type-units__pill asset-type-units__pill--${pillTone(stateOf(unit))}`"
            >
              {{ stateLabel(stateOf(unit)) }}
            </span>
          </span>
          <span class="asset-type-units__actions">
            <RowAction
              v-if="stateOf(unit) === 'toLabel'"
              tone="primary"
              icon="check"
              :aria-label="sk.adminAssetRegistry.stuckOneLabel.replace('{tag}', unit.tagCode)"
              :disabled="busy !== null"
              @click="makeRentable([unit], `stuck-${unit.assetId}`)"
              >{{ sk.adminAssetTypeUnits.stuckOneAction }}</RowAction
            >
            <RowAction
              v-if="stateOf(unit) === 'unavailable'"
              tone="primary"
              :aria-label="
                sk.adminAssetRegistry.makeRentableAgainLabel.replace('{tag}', unit.tagCode)
              "
              :disabled="busy !== null"
              @click="makeRentable([unit], `again-${unit.assetId}`)"
              >{{ sk.adminAssetRegistry.makeRentableAgainAction }}</RowAction
            >
            <RowAction
              icon="print"
              :aria-label="sk.adminAssetTypeUnits.reprintLabel.replace('{tag}', unit.tagCode)"
              :disabled="busy !== null"
              @click="printUnits([unit], `print-${unit.assetId}`)"
              >{{ sk.adminAssetTypeUnits.reprintAction }}</RowAction
            >
            <RowAction
              v-if="stateOf(unit) === 'toLabel'"
              tone="danger"
              :aria-label="sk.adminAssetRegistry.cancelOneLabel.replace('{tag}', unit.tagCode)"
              :disabled="busy !== null"
              @click="cancelTarget = unit"
              >{{ sk.adminAssetRegistry.cancelOneAction }}</RowAction
            >
          </span>
        </li>
      </ul>

      <!-- W9's next step, only while labels wait. -->
      <footer v-if="toLabel.length > 0" class="asset-type-units__next" role="status">
        <p class="asset-type-units__next-text">
          <strong>{{ formatCount(toLabel.length, sk.adminAssetTypeUnits.waitingTitle) }}</strong>
          {{ sk.adminAssetTypeUnits.waitingHint }}
        </p>
        <span class="asset-type-units__next-actions">
          <AppButton
            variant="secondary"
            :disabled="busy !== null"
            :pending="busy === 'print-labels'"
            @click="printUnits(toLabel, 'print-labels')"
          >
            {{ sk.adminAssetTypeUnits.printAction.replace('{count}', String(toLabel.length)) }}
          </AppButton>
          <AppButton
            variant="primary"
            :disabled="busy !== null"
            :pending="busy === 'stuck-all'"
            @click="makeRentable(toLabel, 'stuck-all')"
          >
            {{ sk.adminAssetTypeUnits.stuckAction.replace('{count}', String(toLabel.length)) }}
          </AppButton>
        </span>
      </footer>

      <ConfirmAction
        :open="cancelTarget !== null"
        :title-text="sk.adminAssetRegistry.cancelConfirmTitle"
        :body-text="
          cancelTarget
            ? sk.adminAssetRegistry.cancelConfirmOne.replace('{tag}', cancelTarget.tagCode)
            : ''
        "
        :confirm-label="sk.adminAssetRegistry.cancelConfirmAction"
        :pending="busy === 'cancel'"
        @confirm="confirmCancel"
        @close="cancelTarget = null"
      />
    </section>

    <!-- Only the sheets print; on screen they stay out of the way. -->
    <section v-if="sheetEntries.length > 0" class="asset-type-units__sheets">
      <AssetTagSheet :entries="sheetEntries" />
    </section>
  </div>
</template>

<style scoped>
.asset-type-units__screen {
  display: flex;
  flex-direction: column;
  gap: var(--ht-space-3);
  padding: var(--ht-space-4) var(--ht-space-5);
  border: var(--ht-line-width) solid var(--ht-line);
  border-radius: var(--ht-radius-card);
  background: var(--ht-surface);
}

.asset-type-units__head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--ht-space-3);
}

.asset-type-units__heading {
  margin: 0;
  font-size: var(--ht-text-4);
}

.asset-type-units__add {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--ht-space-2) var(--ht-space-3);
}

.asset-type-units__add-label {
  color: var(--ht-ink-muted);
  font-size: var(--ht-text-2);
}

.asset-type-units__muted {
  margin: 0;
  color: var(--ht-ink-muted);
}

.asset-type-units__empty {
  margin: 0;
  padding: var(--ht-space-4);
  border-radius: var(--ht-radius-card);
  background: var(--ht-warn-wash);
  color: var(--ht-warn-ink);
}

.asset-type-units__list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
}

.asset-type-units__unit {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--ht-space-2) var(--ht-space-4);
  padding: var(--ht-space-2) 0;
  border-top: var(--ht-line-width) solid var(--ht-line);
}

.asset-type-units__qr {
  flex: none;
  color: var(--ht-ink);
}

.asset-type-units__code {
  flex: 0 1 7rem;
  font-family: var(--ht-font-mono);
}

.asset-type-units__state {
  flex: 1 1 8rem;
}

.asset-type-units__pill {
  padding: 3px 10px;
  border-radius: var(--ht-radius-pill);
  font-size: var(--ht-text-1);
  white-space: nowrap;
}

.asset-type-units__pill--ok {
  background: var(--ht-ok-wash);
  color: var(--ht-ok);
}

.asset-type-units__pill--info {
  background: var(--ht-info-wash);
  color: var(--ht-info);
}

.asset-type-units__pill--neutral {
  background: var(--ht-surface-sunk);
  color: var(--ht-ink-muted);
}

.asset-type-units__actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--ht-space-1);
}

.asset-type-units__next {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--ht-space-3);
  padding: var(--ht-space-3) var(--ht-space-4);
  border-radius: var(--ht-radius-card);
  background: var(--ht-info-wash);
}

.asset-type-units__next-text {
  flex: 1 1 16rem;
  margin: 0;
  color: var(--ht-ink);
  font-size: var(--ht-text-2);
}

.asset-type-units__next-actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--ht-space-2);
}

.asset-type-units__sheets {
  display: none;
}

@media print {
  .asset-type-units__screen {
    display: none;
  }

  .asset-type-units__sheets {
    display: block;
  }
}
</style>
