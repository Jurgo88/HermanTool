<!-- C-34 (D-88 amended by D-91, W9, FR-25; #353 follow-up). Registering the
  units of several tools at once, restored from S-20's „Pridať kusy“ tab:
  find a tool by name, take a count (C-26), collect lines, register them in
  one request — or paste or upload CSV rows „id,count“. Every unit waits for
  its label (W9); nothing here makes one rentable. The parent shows it in a
  SidePanel and moves on to the units waiting for a label. -->
<script setup lang="ts">
import { sk } from '~/i18n/sk'
import { formatCount } from '~/utils/format'
import { getErrorCode } from '~/utils/error-code'

interface AssetTypeOption {
  id: number
  name: string
  imageUrl: string | null
}

interface Line {
  assetTypeId: number
  quantity: number
}

const props = defineProps<{ assetTypes: AssetTypeOption[] }>()
const emit = defineEmits<{ registered: [count: number] }>()

const handleAuthError = useOperatorAuthError()

const pickQuery = ref('')
const pickTypeId = ref<number | null>(null)
const quantity = ref(1)
const lines = ref<Line[]>([])
const csv = ref('')
const busy = ref(false)
const errorCode = ref<string | null>(null)
const emptyError = ref(false)

const fold = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()

const typeById = computed(() => new Map(props.assetTypes.map((t) => [t.id, t])))
const nameOf = (id: number) => typeById.value.get(id)?.name ?? String(id)

const pickMatches = computed(() => {
  const query = fold(pickQuery.value.trim())
  if (!query) return []
  return props.assetTypes.filter((type) => fold(type.name).includes(query)).slice(0, 8)
})

const picked = computed(() =>
  pickTypeId.value === null ? null : (typeById.value.get(pickTypeId.value) ?? null),
)
const linesTotal = computed(() => lines.value.reduce((sum, line) => sum + line.quantity, 0))

function pick(id: number) {
  pickTypeId.value = id
  pickQuery.value = ''
}

function addLine() {
  if (pickTypeId.value === null) return
  const existing = lines.value.find((line) => line.assetTypeId === pickTypeId.value)
  if (existing) existing.quantity += quantity.value
  else lines.value.push({ assetTypeId: pickTypeId.value, quantity: quantity.value })
  pickTypeId.value = null
  quantity.value = 1
}

async function register(body: string) {
  errorCode.value = null
  emptyError.value = false
  if (!body.trim()) {
    emptyError.value = true
    return
  }
  busy.value = true
  try {
    const { units } = await $fetch<{ units: unknown[] }>('/api/asset-registry/bulk-register', {
      method: 'POST',
      body: { csv: body },
    })
    lines.value = []
    csv.value = ''
    emit('registered', units.length)
  } catch (err: unknown) {
    if ((await handleAuthError(err)) !== 'unhandled') return
    errorCode.value = getErrorCode(err) ?? 'UNKNOWN'
  } finally {
    busy.value = false
  }
}

const registerLines = () =>
  register(lines.value.map((line) => `${line.assetTypeId},${line.quantity}`).join('\n'))

async function onFileChange(event: Event) {
  const file = (event.target as HTMLInputElement).files?.[0]
  if (file) csv.value = await file.text()
}
</script>

<template>
  <div class="bulk-units">
    <AppAlert v-if="errorCode" :code="errorCode" />
    <p v-if="emptyError" class="bulk-units__error" role="alert">
      {{ sk.adminAssetRegistry.emptyCsvError }}
    </p>
    <p class="bulk-units__muted">{{ sk.adminAssetRegistry.addIntro }}</p>

    <section class="bulk-units__card" aria-labelledby="bulk-units-pick">
      <h3 id="bulk-units-pick" class="bulk-units__heading">
        {{ sk.adminAssetRegistry.addHeading }}
      </h3>
      <div v-if="picked" class="bulk-units__picked">
        <span class="bulk-units__thumb" aria-hidden="true">
          <img v-if="picked.imageUrl" :src="picked.imageUrl" alt="" width="96" height="96" />
        </span>
        <span class="bulk-units__picked-text">
          <span class="bulk-units__muted">{{ sk.adminAssetRegistry.pickedLabel }}</span>
          <strong>{{ picked.name }}</strong>
        </span>
        <AppButton variant="quiet" @click="pickTypeId = null">{{
          sk.adminAssetRegistry.changePickAction
        }}</AppButton>
      </div>
      <template v-else>
        <AppField :label="sk.adminAssetRegistry.pickLabel">
          <template #default="slotProps">
            <input
              :id="slotProps.id"
              v-model="pickQuery"
              type="search"
              autocomplete="off"
              :placeholder="sk.adminAssetRegistry.pickPlaceholder"
            />
          </template>
        </AppField>
        <ul v-if="pickMatches.length > 0" class="bulk-units__matches">
          <li v-for="type in pickMatches" :key="type.id">
            <button type="button" class="bulk-units__match" @click="pick(type.id)">
              <span class="bulk-units__thumb bulk-units__thumb--small" aria-hidden="true">
                <img v-if="type.imageUrl" :src="type.imageUrl" alt="" width="64" height="64" />
              </span>
              {{ type.name }}
            </button>
          </li>
        </ul>
        <p v-else-if="pickQuery.trim()" class="bulk-units__muted">
          {{ sk.adminAssetRegistry.pickNoMatch }}
        </p>
      </template>

      <div class="bulk-units__add-row">
        <span class="bulk-units__label">{{ sk.adminAssetRegistry.quantityLabel }}</span>
        <QuantityStepper
          v-model="quantity"
          :max="200"
          :decrease-label="sk.adminAssetRegistry.quantityDecrease"
          :increase-label="sk.adminAssetRegistry.quantityIncrease"
        />
        <AppButton variant="secondary" :disabled="pickTypeId === null" @click="addLine">
          {{ sk.adminAssetRegistry.addLineAction }}
        </AppButton>
      </div>
    </section>

    <section class="bulk-units__card" aria-labelledby="bulk-units-lines">
      <h3 id="bulk-units-lines" class="bulk-units__heading">
        {{ sk.adminAssetRegistry.linesHeading }}
      </h3>
      <p v-if="lines.length === 0" class="bulk-units__muted">
        {{ sk.adminAssetRegistry.linesEmpty }}
      </p>
      <ul v-else class="bulk-units__lines">
        <li v-for="(line, index) in lines" :key="line.assetTypeId" class="bulk-units__line">
          <span class="bulk-units__line-name">{{ nameOf(line.assetTypeId) }}</span>
          <QuantityStepper
            v-model="line.quantity"
            :max="200"
            :decrease-label="sk.adminAssetRegistry.quantityDecrease"
            :increase-label="sk.adminAssetRegistry.quantityIncrease"
          />
          <button
            type="button"
            class="bulk-units__remove"
            :aria-label="
              sk.adminAssetRegistry.removeLineLabel.replace('{name}', nameOf(line.assetTypeId))
            "
            @click="lines.splice(index, 1)"
          >
            <span aria-hidden="true">{{ sk.adminAssetRegistry.removeLineGlyph }}</span>
          </button>
        </li>
      </ul>
      <AppButton
        variant="primary"
        :disabled="lines.length === 0 || busy"
        :pending="busy"
        @click="registerLines"
      >
        {{
          busy
            ? sk.adminAssetRegistry.submitting
            : sk.adminAssetRegistry.submitAction.replace(
                '{count}',
                formatCount(linesTotal, sk.adminAssetRegistry.unitCount),
              )
        }}
      </AppButton>
    </section>

    <details class="bulk-units__csv">
      <summary>{{ sk.adminAssetRegistry.csvToggle }}</summary>
      <p class="bulk-units__muted">{{ sk.adminAssetRegistry.csvHelp }}</p>
      <AppField :label="sk.adminAssetRegistry.csvFileLabel">
        <template #default="slotProps">
          <input :id="slotProps.id" type="file" accept=".csv,text/csv" @change="onFileChange" />
        </template>
      </AppField>
      <AppField :label="sk.adminAssetRegistry.csvTextareaLabel">
        <template #default="slotProps">
          <textarea :id="slotProps.id" v-model="csv" rows="5" />
        </template>
      </AppField>
      <AppButton variant="secondary" :disabled="busy" :pending="busy" @click="register(csv)">
        {{ sk.adminAssetRegistry.csvSubmitAction }}
      </AppButton>
    </details>
  </div>
</template>

<style scoped>
.bulk-units {
  display: flex;
  flex-direction: column;
  gap: var(--ht-space-4);
}

.bulk-units__card {
  display: flex;
  flex-direction: column;
  gap: var(--ht-space-3);
  padding: var(--ht-space-4);
  border: var(--ht-line-width) solid var(--ht-line);
  border-radius: var(--ht-radius-card);
  background: var(--ht-surface);
}

.bulk-units__heading {
  margin: 0;
  font-size: var(--ht-text-3);
}

.bulk-units__muted {
  margin: 0;
  color: var(--ht-ink-muted);
}

.bulk-units__error {
  margin: 0;
  color: var(--ht-danger);
  font-weight: 600;
}

.bulk-units__picked,
.bulk-units__add-row,
.bulk-units__line {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--ht-space-3);
}

.bulk-units__picked-text {
  flex: 1 1 12rem;
  display: flex;
  flex-direction: column;
}

.bulk-units__thumb {
  flex: none;
  width: 48px;
  height: 48px;
  border-radius: var(--ht-radius-card);
  background: var(--ht-surface-sunk);
  overflow: hidden;
}

.bulk-units__thumb--small {
  width: 32px;
  height: 32px;
}

.bulk-units__thumb img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.bulk-units__matches,
.bulk-units__lines {
  margin: 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: var(--ht-space-1);
}

.bulk-units__match {
  display: flex;
  align-items: center;
  gap: var(--ht-space-3);
  width: 100%;
  min-height: var(--ht-hit-min);
  padding: var(--ht-space-1) var(--ht-space-2);
  border: var(--ht-line-width) solid var(--ht-line);
  border-radius: var(--ht-radius-card);
  background: var(--ht-surface);
  color: var(--ht-ink);
  font: inherit;
  text-align: left;
  cursor: pointer;
}

.bulk-units__match:hover {
  background: var(--ht-surface-sunk);
}

.bulk-units__label {
  font-weight: 600;
}

.bulk-units__line {
  padding: var(--ht-space-2) 0;
  border-top: var(--ht-line-width) solid var(--ht-line);
}

.bulk-units__line:first-child {
  border-top: 0;
}

.bulk-units__line-name {
  flex: 1 1 12rem;
  font-weight: 600;
}

.bulk-units__remove {
  min-width: var(--ht-hit-min);
  min-height: var(--ht-hit-min);
  border: 0;
  background: transparent;
  color: var(--ht-ink-muted);
  font: inherit;
  font-size: var(--ht-text-4);
  cursor: pointer;
}

.bulk-units__csv summary {
  cursor: pointer;
  font-weight: 600;
}

.bulk-units__csv[open] {
  display: flex;
  flex-direction: column;
  gap: var(--ht-space-3);
}

.bulk-units__match:focus-visible,
.bulk-units__remove:focus-visible {
  outline: var(--ht-focus-ring-width) solid var(--ht-signal-deep);
  outline-offset: var(--ht-focus-ring-offset);
}
</style>
