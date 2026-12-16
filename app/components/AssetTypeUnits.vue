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
const registeredCount = ref<number | null>(null)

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
    const { units } = await $fetch<{ units: UnitRef[] }>('/api/asset-registry/bulk-register', {
      method: 'POST',
      body: { csv: `${props.assetTypeId},${quantity.value}` },
    })
    registeredCount.value = units.length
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
    registeredCount.value = null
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
    <div class="asset-type-units__screen">
      <AppAlert v-if="errorCode" :code="errorCode" />
      <p
        v-if="registeredCount !== null && toLabel.length > 0"
        class="asset-type-units__notice"
        role="status"
      >
        {{
          sk.adminAssetRegistry.registeredNotice.replace(
            '{count}',
            formatCount(registeredCount, sk.adminAssetRegistry.unitCount),
          )
        }}
      </p>

      <div class="asset-type-units__layout">
        <section class="asset-type-units__card" aria-labelledby="asset-type-units-heading">
          <h2 id="asset-type-units-heading" class="asset-type-units__heading">
            {{ sk.adminAssetTypeUnits.heading.replace('{count}', String(tagged.length)) }}
          </h2>
          <p v-if="status === 'loading'" class="asset-type-units__muted">
            {{ sk.adminAssetTypeUnits.loading }}
          </p>
          <EmptyState
            v-else-if="status === 'loaded' && tagged.length === 0"
            :message="sk.adminAssetTypeUnits.empty"
          />
          <ul v-else class="asset-type-units__list">
            <li v-for="unit in tagged" :key="unit.assetId" class="asset-type-units__unit">
              <svg
                class="asset-type-units__qr"
                width="40"
                height="40"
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
                <AppButton
                  v-if="stateOf(unit) === 'toLabel'"
                  variant="quiet"
                  :aria-label="sk.adminAssetRegistry.stuckOneLabel.replace('{tag}', unit.tagCode)"
                  :disabled="busy !== null"
                  :pending="busy === `stuck-${unit.assetId}`"
                  @click="makeRentable([unit], `stuck-${unit.assetId}`)"
                >
                  {{ sk.adminAssetRegistry.stuckOneAction }}
                </AppButton>
                <AppButton
                  v-if="stateOf(unit) === 'unavailable'"
                  variant="quiet"
                  :aria-label="
                    sk.adminAssetRegistry.makeRentableAgainLabel.replace('{tag}', unit.tagCode)
                  "
                  :disabled="busy !== null"
                  :pending="busy === `again-${unit.assetId}`"
                  @click="makeRentable([unit], `again-${unit.assetId}`)"
                >
                  {{ sk.adminAssetRegistry.makeRentableAgainAction }}
                </AppButton>
                <AppButton
                  variant="quiet"
                  :aria-label="sk.adminAssetTypeUnits.reprintLabel.replace('{tag}', unit.tagCode)"
                  :disabled="busy !== null"
                  :pending="busy === `print-${unit.assetId}`"
                  @click="printUnits([unit], `print-${unit.assetId}`)"
                >
                  {{ sk.adminAssetTypeUnits.reprintAction }}
                </AppButton>
                <AppButton
                  v-if="stateOf(unit) === 'toLabel'"
                  variant="quiet"
                  class="asset-type-units__danger"
                  :aria-label="sk.adminAssetRegistry.cancelOneLabel.replace('{tag}', unit.tagCode)"
                  :disabled="busy !== null"
                  @click="cancelTarget = unit"
                >
                  {{ sk.adminAssetRegistry.cancelOneAction }}
                </AppButton>
              </span>
            </li>
          </ul>
        </section>

        <aside class="asset-type-units__side">
          <section class="asset-type-units__card" aria-labelledby="asset-type-units-add">
            <h2 id="asset-type-units-add" class="asset-type-units__heading">
              {{ sk.adminAssetTypeUnits.addHeading }}
            </h2>
            <div class="asset-type-units__stepper">
              <label for="asset-type-units-quantity">{{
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
            </div>
            <AppButton
              variant="primary"
              :disabled="busy !== null"
              :pending="busy === 'register'"
              @click="register"
            >
              {{ sk.adminAssetTypeUnits.addAction.replace('{count}', String(quantity)) }}
            </AppButton>
          </section>

          <section class="asset-type-units__card" aria-labelledby="asset-type-units-steps">
            <h2 id="asset-type-units-steps" class="asset-type-units__heading">
              {{ sk.adminAssetTypeUnits.stepsHeading }}
            </h2>
            <ol class="asset-type-units__steps">
              <li v-for="(step, index) in sk.adminAssetTypeUnits.steps" :key="index">
                {{ step }}
              </li>
            </ol>
            <div v-if="toLabel.length > 0" class="asset-type-units__step-actions">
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
            </div>
          </section>
        </aside>
      </div>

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
    </div>

    <!-- Only the sheets print; on screen they stay out of the way. -->
    <section v-if="sheetEntries.length > 0" class="asset-type-units__sheets">
      <AssetTagSheet :entries="sheetEntries" />
    </section>
  </div>
</template>

<style scoped>
.asset-type-units__layout {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  gap: var(--ht-space-4);
}

.asset-type-units__layout > .asset-type-units__card {
  flex: 999 1 28rem;
  min-width: 0;
}

.asset-type-units__side {
  flex: 1 1 18rem;
  display: flex;
  flex-direction: column;
  gap: var(--ht-space-4);
}

.asset-type-units__card {
  display: flex;
  flex-direction: column;
  gap: var(--ht-space-3);
  padding: var(--ht-space-4);
  background: var(--ht-surface);
  border: var(--ht-line-width) solid var(--ht-line);
  border-radius: var(--ht-radius-card);
}

.asset-type-units__heading {
  margin: 0;
  font-size: var(--ht-text-3);
}

.asset-type-units__muted {
  margin: 0;
  color: var(--ht-ink-muted);
}

.asset-type-units__notice {
  margin: 0 0 var(--ht-space-3);
  padding: var(--ht-space-3);
  border-radius: var(--ht-radius-card);
  background: var(--ht-surface-sunk);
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
  gap: var(--ht-space-4);
  padding: var(--ht-space-3) 0;
  border-top: var(--ht-line-width) solid var(--ht-line);
}

.asset-type-units__unit:first-child {
  border-top: 0;
}

.asset-type-units__qr {
  flex: none;
  color: var(--ht-ink);
}

.asset-type-units__code {
  flex: 0 1 9rem;
  font-family: var(--ht-font-mono);
  font-size: var(--ht-text-3);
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

.asset-type-units__danger {
  color: var(--ht-danger);
}

.asset-type-units__stepper {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--ht-space-3);
}

.asset-type-units__steps {
  margin: 0;
  padding-left: var(--ht-space-5);
  display: flex;
  flex-direction: column;
  gap: var(--ht-space-2);
}

.asset-type-units__step-actions {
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
