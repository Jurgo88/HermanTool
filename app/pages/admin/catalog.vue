<script setup lang="ts">
// Catalog admin surface (FR-01, FR-37, S-19; A-09: low-frequency, distinct
// from the counter interaction). Every request goes through the Nitro
// routes under server/api/catalog/asset-types/*, which gate on
// requireOperator — a 401 here means the session is missing or expired,
// so this page sends the Operator back to /login (mid-task: asks for the
// password over the page instead, #313) rather than showing an error.
//
// Three tabs (owner review, 20 October 2026): the tools as a searchable
// list, edited in a side panel (C-29); every day rate and deposit in one
// table (OQ #29: the imported prices are placeholders); and the catalog
// filters (D-54). Price rows save one AssetType at a time so partial success
// can be reported without losing edits. Unpublish lives in the panel and
// goes through ConfirmAction (C-19).
import { sk } from '~/i18n/sk'
import { formatMoney } from '~/utils/format'
import { getErrorCode } from '~/utils/error-code'
import type { EditableAssetType } from '~/components/AssetTypeEditor.vue'
import type { CatalogImageView } from '~/components/CatalogImageGallery.vue'

definePageMeta({ layout: 'admin' })

interface AssetTypeView extends EditableAssetType {
  published: boolean
  // D-67 (#287): null = not offered by the hour.
  hourlyRate: { amount: number; currency: string } | null
}

interface Entry {
  id: number
  label: string
}

// useNuxtApp()/useRequestFetch() must be called synchronously here, at
// the top of setup, before any `await` — that's the only point where
// Nuxt's composable context is guaranteed available. runWithContext()
// below re-establishes it inside the nested async catch handlers.
const handleAuthError = useOperatorAuthError()
const requestFetch = useRequestFetch()
const route = useRoute()
const router = useRouter()

const assetTypes = ref<AssetTypeView[]>([])
const powerSources = ref<Entry[]>([])
const useAreas = ref<Entry[]>([])
const errorCode = ref<string | null>(null)
const savedId = ref<number | null>(null)

// A number field's v-model hands back a number once typed into, a string
// before; both are read the same way.
function toMinorUnits(euros: string | number): number {
  return Math.round(Number(euros) * 100)
}

async function load() {
  try {
    // useRequestFetch(), not plain $fetch: during SSR, plain $fetch
    // making an internal request to our own API does not forward the
    // browser's cookies, so the session-gated route would 401 on every
    // first load even when the Operator is genuinely signed in.
    assetTypes.value = await requestFetch<AssetTypeView[]>('/api/catalog/asset-types')
    resetPrices()
  } catch (err: unknown) {
    await handleFetchError(err)
  }
}

async function loadEditorOptions() {
  try {
    ;[powerSources.value, useAreas.value] = await Promise.all([
      requestFetch<Entry[]>('/api/catalog/classification/power-sources'),
      requestFetch<Entry[]>('/api/catalog/classification/use-areas'),
    ])
  } catch (err: unknown) {
    await handleFetchError(err)
  }
}

async function handleFetchError(err: unknown) {
  if ((await handleAuthError(err)) !== 'unhandled') return
  errorCode.value = getErrorCode(err) ?? 'UNKNOWN'
}

// --- Tabs, kept in the address so a reload or a shared link keeps them ---

type Tab = 'tools' | 'prices' | 'filters'
const tab = computed<Tab>(() => {
  const value = route.query.tab
  return value === 'prices' || value === 'filters' ? value : 'tools'
})

const visitedTabs = ref(new Set<Tab>([tab.value]))

watch(tab, (selected) => {
  if (!visitedTabs.value.has(selected)) {
    visitedTabs.value = new Set(visitedTabs.value).add(selected)
  }
})

function tabId(value: Tab) {
  return `admin-catalog-tab-${value}`
}

function tabPanelId(value: Tab) {
  return `admin-catalog-panel-${value}`
}

async function setTab(next: Tab, moveFocus = false) {
  visitedTabs.value = new Set(visitedTabs.value).add(next)
  await router.replace({ query: { ...route.query, tab: next === 'tools' ? undefined : next } })
  if (moveFocus) {
    await nextTick()
    document.getElementById(tabId(next))?.focus()
  }
}

function onTabKeydown(event: KeyboardEvent, current: Tab) {
  const currentIndex = tabs.value.findIndex((item) => item.id === current)
  let next: Tab | undefined

  if (event.key === 'ArrowRight') {
    next = tabs.value[(currentIndex + 1) % tabs.value.length]?.id
  } else if (event.key === 'ArrowLeft') {
    next = tabs.value[(currentIndex - 1 + tabs.value.length) % tabs.value.length]?.id
  } else if (event.key === 'Home') {
    next = tabs.value[0]?.id
  } else if (event.key === 'End') {
    next = tabs.value[tabs.value.length - 1]?.id
  }

  if (next) {
    event.preventDefault()
    void setTab(next, true)
  }
}

const tabs = computed(() => [
  { id: 'tools' as const, label: sk.adminCatalog.tabs.tools },
  { id: 'prices' as const, label: sk.adminCatalog.tabs.prices },
  { id: 'filters' as const, label: sk.adminCatalog.tabs.filters },
])

// --- The list: search and a filter by state ---

type Show = 'all' | 'published' | 'unpublished' | 'accessories'
const search = ref('')
const show = ref<Show>('all')

// Diacritics do not matter when searching: "vrtacka" finds "Vŕtačka".
const fold = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()

const matchesShow = (assetType: AssetTypeView, value: Show) =>
  value === 'all' ||
  (value === 'published' && assetType.published) ||
  (value === 'unpublished' && !assetType.published) ||
  (value === 'accessories' && assetType.principalIds.length > 0)

const showOptions = computed(() =>
  (['all', 'published', 'unpublished', 'accessories'] as const).map((value) => ({
    value,
    label: sk.adminCatalog.show[value],
    count: assetTypes.value.filter((a) => matchesShow(a, value)).length,
  })),
)

const visible = computed(() => {
  const query = fold(search.value.trim())
  return assetTypes.value.filter(
    (assetType) =>
      matchesShow(assetType, show.value) && (!query || fold(assetType.name).includes(query)),
  )
})

// --- The side panel: edit one tool, or create a new one ---

const form = reactive({
  name: '',
  description: '',
  dayRateEuros: '',
  depositEuros: '',
})
const panel = ref<'edit' | 'new' | null>(null)
const editingId = ref<number | null>(null)
const savingEdit = ref(false)
const creating = ref(false)
const editorDirty = ref(false)
const editing = computed(() => assetTypes.value.find((a) => a.id === editingId.value) ?? null)

const principalCandidates = computed(() =>
  assetTypes.value
    .filter((candidate) => candidate.id !== editingId.value && candidate.principalIds.length === 0)
    .map(({ id, name }) => ({ id, name })),
)

function startEdit(assetType: AssetTypeView) {
  errorCode.value = null
  savedId.value = null
  editorDirty.value = false
  editingId.value = assetType.id
  panel.value = 'edit'
}

function startNew() {
  errorCode.value = null
  form.name = ''
  form.description = ''
  form.dayRateEuros = ''
  form.depositEuros = ''
  panel.value = 'new'
}

const showDiscardConfirm = ref(false)

function closePanel() {
  panel.value = null
  editingId.value = null
  // #318: an editor opened from the quick search leaves no ?edit behind.
  if (route.query.edit !== undefined) {
    void router.replace({ query: { ...route.query, edit: undefined } })
  }
  editorDirty.value = false
  showDiscardConfirm.value = false
  form.name = ''
  form.description = ''
  form.dayRateEuros = ''
  form.depositEuros = ''
}

const panelDirty = computed(() => {
  if (panel.value === 'edit') return editorDirty.value
  if (panel.value === 'new') {
    return [form.name, form.description, form.dayRateEuros, form.depositEuros].some(
      (value) => String(value).length > 0,
    )
  }
  return false
})

function requestClosePanel() {
  if (savingEdit.value || creating.value || publishing.value) return
  if (panelDirty.value) {
    showDiscardConfirm.value = true
    return
  }
  closePanel()
}

function discardPanelChanges() {
  closePanel()
}

// D-78: images are saved by the gallery itself; only the list's thumbnail
// needs to follow.
function onImagesChange(id: number, images: CatalogImageView[]) {
  const assetType = assetTypes.value.find((a) => a.id === id)
  if (assetType) assetType.imageUrl = images[0]?.url ?? null
}

async function saveEdit(body: Record<string, unknown>) {
  if (editingId.value === null) return
  const id = editingId.value
  errorCode.value = null
  savingEdit.value = true
  try {
    await $fetch(`/api/catalog/asset-types/${id}`, { method: 'PATCH', body })
    closePanel()
    savedId.value = id
    await load()
  } catch (err: unknown) {
    await handleFetchError(err)
  } finally {
    savingEdit.value = false
  }
}

async function createAssetType() {
  errorCode.value = null
  creating.value = true
  try {
    await $fetch('/api/catalog/asset-types', {
      method: 'POST',
      body: {
        name: form.name,
        description: form.description,
        dayRate: { amount: toMinorUnits(form.dayRateEuros), currency: 'EUR' },
        depositAmount: { amount: toMinorUnits(form.depositEuros), currency: 'EUR' },
      },
    })
    form.name = ''
    form.description = ''
    form.dayRateEuros = ''
    form.depositEuros = ''
    closePanel()
    await load()
  } catch (err: unknown) {
    await handleFetchError(err)
  } finally {
    creating.value = false
  }
}

const publishing = ref(false)

async function publish(assetType: AssetTypeView) {
  errorCode.value = null
  publishing.value = true
  try {
    await $fetch(`/api/catalog/asset-types/${assetType.id}/publish`, { method: 'POST' })
    await load()
  } catch (err: unknown) {
    await handleFetchError(err)
  } finally {
    publishing.value = false
  }
}

const showUnpublishConfirm = ref(false)
const unpublishing = ref(false)

async function confirmUnpublish() {
  if (!editing.value) return
  errorCode.value = null
  unpublishing.value = true
  try {
    await $fetch(`/api/catalog/asset-types/${editing.value.id}/unpublish`, { method: 'POST' })
    showUnpublishConfirm.value = false
    await load()
  } catch (err: unknown) {
    await handleFetchError(err)
  } finally {
    unpublishing.value = false
  }
}

// --- Prices: every day rate and deposit in one table, saved together ---

// D-67 (#287): an empty hourly rate means "not offered by the hour".
const priceDraft = reactive<
  Record<
    number,
    { dayRate: string | number; deposit: string | number; hourlyRate: string | number }
  >
>({})
const savingPrices = ref(false)
const pricesSavedCount = ref<number | null>(null)
const pricesPartialSavedCount = ref<number | null>(null)

const toEuros = (minor: number) => (minor / 100).toFixed(2)

function clearPriceSaveFeedback() {
  pricesSavedCount.value = null
  pricesPartialSavedCount.value = null
}

function resetPrices() {
  for (const assetType of assetTypes.value) {
    priceDraft[assetType.id] = {
      dayRate: toEuros(assetType.dayRate.amount),
      deposit: toEuros(assetType.depositAmount.amount),
      hourlyRate: assetType.hourlyRate ? toEuros(assetType.hourlyRate.amount) : '',
    }
  }
  clearPriceSaveFeedback()
}

// Whole euros or euro cents, at most two decimals, checked on the text:
// `Number(value) * 100` is not exact in floating point (1.15 * 100 =
// 114.99999999999999) and wrongly refused such prices.
const isValidEuros = (value: string | number) => /^\d+(\.\d{1,2})?$/.test(String(value).trim())

// Empty, or a positive amount (D-67: a zero hourly rate would rent for free).
const isValidHourlyRate = (value: string | number) =>
  String(value).trim() === '' || (isValidEuros(value) && Number(value) > 0)
const hourlyRateOf = (value: string | number) =>
  String(value).trim() === '' ? null : toMinorUnits(value)

function hourlyRateChanged(assetType: AssetTypeView): boolean {
  const draft = priceDraft[assetType.id]
  if (!draft) return false
  if (!isValidHourlyRate(draft.hourlyRate)) return true
  return hourlyRateOf(draft.hourlyRate) !== (assetType.hourlyRate?.amount ?? null)
}

function dayPriceChanged(assetType: AssetTypeView): boolean {
  const draft = priceDraft[assetType.id]
  if (!draft) return false
  if (!isValidEuros(draft.dayRate) || !isValidEuros(draft.deposit)) return true
  return (
    toMinorUnits(draft.dayRate) !== assetType.dayRate.amount ||
    toMinorUnits(draft.deposit) !== assetType.depositAmount.amount
  )
}

function priceChanged(assetType: AssetTypeView): boolean {
  return dayPriceChanged(assetType) || hourlyRateChanged(assetType)
}

const changedPrices = computed(() => assetTypes.value.filter(priceChanged))
const pricesInvalid = computed(() =>
  changedPrices.value.some(
    (a) =>
      !isValidEuros(priceDraft[a.id]!.dayRate) ||
      !isValidEuros(priceDraft[a.id]!.deposit) ||
      !isValidHourlyRate(priceDraft[a.id]!.hourlyRate),
  ),
)

const priceRows = computed(() => {
  const query = fold(search.value.trim())
  return assetTypes.value.filter((assetType) => !query || fold(assetType.name).includes(query))
})

async function savePrices() {
  if (changedPrices.value.length === 0 || pricesInvalid.value) return
  errorCode.value = null
  clearPriceSaveFeedback()
  savingPrices.value = true
  let saved = 0
  try {
    for (const assetType of [...changedPrices.value]) {
      const draft = priceDraft[assetType.id]!
      const dayRateAmount = toMinorUnits(draft.dayRate)
      const depositAmount = toMinorUnits(draft.deposit)
      const hourlyAmount = hourlyRateOf(draft.hourlyRate)
      if (dayPriceChanged(assetType)) {
        await $fetch(`/api/catalog/asset-types/${assetType.id}`, {
          method: 'PATCH',
          body: {
            dayRate: { amount: dayRateAmount, currency: assetType.dayRate.currency },
            depositAmount: { amount: depositAmount, currency: assetType.depositAmount.currency },
          },
        })
      }
      // D-67 (#287): its own endpoint, so it can be cleared.
      if (hourlyRateChanged(assetType)) {
        await $fetch(`/api/catalog/asset-types/${assetType.id}/hourly-rate`, {
          method: 'PUT',
          body: {
            hourlyRate:
              hourlyAmount === null
                ? null
                : { amount: hourlyAmount, currency: assetType.dayRate.currency },
          },
        })
      }
      const index = assetTypes.value.findIndex((current) => current.id === assetType.id)
      const current = assetTypes.value[index]
      if (current) {
        assetTypes.value[index] = {
          ...current,
          dayRate: { ...current.dayRate, amount: dayRateAmount },
          depositAmount: { ...current.depositAmount, amount: depositAmount },
          hourlyRate:
            hourlyAmount === null
              ? null
              : { amount: hourlyAmount, currency: current.dayRate.currency },
        }
      }
      saved += 1
    }
    pricesSavedCount.value = saved
  } catch (err: unknown) {
    if (saved > 0) pricesPartialSavedCount.value = saved
    await handleFetchError(err)
  } finally {
    savingPrices.value = false
  }
}

await Promise.all([load(), loadEditorOptions()])

// #318 (C-30): the quick search opens an AssetType straight in the editor.
function openFromQuery() {
  const id = Number(route.query.edit)
  const found = Number.isInteger(id) ? assetTypes.value.find((a) => a.id === id) : undefined
  if (found && editingId.value !== found.id) startEdit(found)
}
openFromQuery()
watch(() => route.query.edit, openFromQuery)
</script>

<template>
  <main class="admin-catalog">
    <header class="admin-catalog__head">
      <h1 class="admin-catalog__title">{{ sk.adminCatalog.title }}</h1>
      <AppButton variant="primary" @click="startNew">{{ sk.adminCatalog.newAction }}</AppButton>
    </header>

    <div class="admin-catalog__tabs" role="tablist" :aria-label="sk.adminCatalog.tabsLabel">
      <button
        v-for="item in tabs"
        :id="tabId(item.id)"
        :key="item.id"
        type="button"
        role="tab"
        class="admin-catalog__tab"
        :aria-controls="visitedTabs.has(item.id) ? tabPanelId(item.id) : undefined"
        :aria-selected="tab === item.id"
        :tabindex="tab === item.id ? 0 : -1"
        @click="setTab(item.id)"
        @keydown="onTabKeydown($event, item.id)"
      >
        {{ item.label }}
      </button>
    </div>

    <AppAlert :code="errorCode" />

    <!-- Tools -->
    <section
      v-if="visitedTabs.has('tools')"
      v-show="tab === 'tools'"
      :id="tabPanelId('tools')"
      class="admin-catalog__panel"
      role="tabpanel"
      :aria-labelledby="tabId('tools')"
      tabindex="0"
    >
      <div class="admin-catalog__toolbar">
        <AppField :label="sk.adminCatalog.searchLabel">
          <template #default="slotProps">
            <input :id="slotProps.id" v-model="search" type="search" autocomplete="off" />
          </template>
        </AppField>
        <div class="admin-catalog__show" role="group" :aria-label="sk.adminCatalog.showLabel">
          <button
            v-for="option in showOptions"
            :key="option.value"
            type="button"
            class="admin-catalog__show-option"
            :aria-pressed="show === option.value"
            @click="show = option.value"
          >
            {{ option.label }} <span class="admin-catalog__show-count">{{ option.count }}</span>
          </button>
        </div>
      </div>

      <EmptyState v-if="visible.length === 0" :message="sk.adminCatalog.noMatch" />
      <ul v-else class="admin-catalog__list">
        <li v-for="assetType in visible" :key="assetType.id" class="admin-catalog__row">
          <span class="admin-catalog__thumb" aria-hidden="true">
            <img
              v-if="assetType.imageUrl"
              :src="assetType.imageUrl"
              alt=""
              width="96"
              height="96"
              loading="lazy"
            />
          </span>
          <span class="admin-catalog__row-text">
            <span class="admin-catalog__row-name">
              {{ assetType.name }}
              <span v-if="assetType.principalIds.length > 0" class="admin-catalog__tag">
                {{ sk.adminCatalog.accessoryBadge }}
              </span>
            </span>
            <span class="admin-catalog__row-meta">
              {{ sk.adminCatalog.perDay.replace('{amount}', formatMoney(assetType.dayRate)) }} ·
              {{
                sk.adminCatalog.depositMeta.replace(
                  '{amount}',
                  formatMoney(assetType.depositAmount),
                )
              }}
            </span>
            <span v-if="savedId === assetType.id" class="admin-catalog__saved" role="status">
              {{ sk.adminCatalog.saved }}
            </span>
          </span>
          <StateChip
            :tone="assetType.published ? 'confirmed' : 'neutral'"
            :label="assetType.published ? sk.adminCatalog.published : sk.adminCatalog.unpublished"
          />
          <AppButton
            variant="secondary"
            :aria-label="sk.adminCatalog.editActionFor.replace('{name}', assetType.name)"
            @click="startEdit(assetType)"
          >
            {{ sk.adminCatalog.editAction }}
          </AppButton>
        </li>
      </ul>
    </section>

    <!-- Prices -->
    <section
      v-if="visitedTabs.has('prices')"
      v-show="tab === 'prices'"
      :id="tabPanelId('prices')"
      class="admin-catalog__panel"
      role="tabpanel"
      :aria-labelledby="tabId('prices')"
      tabindex="0"
    >
      <AppAlert variant="warn" :message="sk.adminCatalog.provisionalPricesNotice" />
      <div class="admin-catalog__price-toolbar">
        <div class="admin-catalog__price-heading">
          <h2>{{ sk.adminCatalog.pricesHeading }}</h2>
          <p>{{ sk.adminCatalog.pricesIntro }}</p>
        </div>
        <div class="admin-catalog__price-tools">
          <AppField :label="sk.adminCatalog.searchLabel">
            <template #default="slotProps">
              <input :id="slotProps.id" v-model="search" type="search" autocomplete="off" />
            </template>
          </AppField>
          <div class="admin-catalog__price-summary" aria-live="polite">
            <span class="admin-catalog__price-summary-stat">
              <strong>{{ priceRows.length }}</strong>
              <span>{{ sk.adminCatalog.pricesShownLabel }}</span>
            </span>
            <span class="admin-catalog__price-summary-stat">
              <strong>{{ changedPrices.length }}</strong>
              <span>{{ sk.adminCatalog.pricesChangedLabel }}</span>
            </span>
          </div>
        </div>
      </div>

      <div class="admin-catalog__prices">
        <div class="admin-catalog__prices-head" aria-hidden="true">
          <span>{{ sk.adminCatalog.columnName }}</span>
          <span>{{ sk.adminCatalog.fieldDayRate }}</span>
          <span>{{ sk.adminCatalog.fieldDeposit }}</span>
          <span>{{ sk.adminCatalog.fieldHourlyRate }}</span>
        </div>
        <div
          v-for="assetType in priceRows"
          :key="assetType.id"
          class="admin-catalog__price-row"
          :class="{ 'admin-catalog__price-row--changed': priceChanged(assetType) }"
        >
          <div class="admin-catalog__price-name">
            <span>{{ assetType.name }}</span>
            <span v-if="priceChanged(assetType)" class="admin-catalog__price-changed">
              {{ sk.adminCatalog.priceDraftChanged }}
            </span>
          </div>
          <label class="admin-catalog__price-cell">
            <span class="admin-catalog__price-label" aria-hidden="true">{{
              sk.adminCatalog.fieldDayRate
            }}</span>
            <input
              v-model="priceDraft[assetType.id]!.dayRate"
              type="number"
              inputmode="decimal"
              min="0"
              step="0.01"
              :aria-label="sk.adminCatalog.dayRateFor.replace('{name}', assetType.name)"
              :aria-invalid="!isValidEuros(priceDraft[assetType.id]!.dayRate) ? 'true' : undefined"
              :disabled="savingPrices"
              @input="clearPriceSaveFeedback"
            />
          </label>
          <label class="admin-catalog__price-cell">
            <span class="admin-catalog__price-label" aria-hidden="true">{{
              sk.adminCatalog.fieldDeposit
            }}</span>
            <input
              v-model="priceDraft[assetType.id]!.deposit"
              type="number"
              inputmode="decimal"
              min="0"
              step="0.01"
              :aria-label="sk.adminCatalog.depositFor.replace('{name}', assetType.name)"
              :aria-invalid="!isValidEuros(priceDraft[assetType.id]!.deposit) ? 'true' : undefined"
              :disabled="savingPrices"
              @input="clearPriceSaveFeedback"
            />
          </label>
          <!-- D-67 (#287): empty = not rented by the hour. -->
          <label class="admin-catalog__price-cell">
            <span class="admin-catalog__price-label" aria-hidden="true">{{
              sk.adminCatalog.fieldHourlyRate
            }}</span>
            <input
              v-model="priceDraft[assetType.id]!.hourlyRate"
              type="number"
              inputmode="decimal"
              min="0.01"
              step="0.01"
              :placeholder="sk.adminCatalog.hourlyRateNotOffered"
              :aria-label="sk.adminCatalog.hourlyRateFor.replace('{name}', assetType.name)"
              :aria-invalid="
                !isValidHourlyRate(priceDraft[assetType.id]!.hourlyRate) ? 'true' : undefined
              "
              :disabled="savingPrices"
              @input="clearPriceSaveFeedback"
            />
          </label>
        </div>
        <p v-if="priceRows.length === 0" class="admin-catalog__price-empty">
          {{ sk.adminCatalog.noMatch }}
        </p>
      </div>

      <div class="admin-catalog__prices-bar">
        <p v-if="pricesInvalid" class="admin-catalog__prices-error" role="alert">
          {{ sk.adminCatalog.pricesInvalid }}
        </p>
        <p v-else-if="pricesPartialSavedCount !== null" class="admin-catalog__saved" role="status">
          {{
            sk.adminCatalog.pricesPartiallySaved.replace('{count}', String(pricesPartialSavedCount))
          }}
        </p>
        <p
          v-else-if="pricesSavedCount !== null && changedPrices.length === 0"
          class="admin-catalog__saved"
          role="status"
        >
          {{ sk.adminCatalog.pricesSaved.replace('{count}', String(pricesSavedCount)) }}
        </p>
        <p v-else class="admin-catalog__prices-count">
          {{ sk.adminCatalog.pricesChanged.replace('{count}', String(changedPrices.length)) }}
        </p>
        <div class="admin-catalog__prices-actions">
          <AppButton
            variant="quiet"
            :disabled="changedPrices.length === 0 || savingPrices"
            @click="resetPrices"
          >
            {{ sk.adminCatalog.pricesReset }}
          </AppButton>
          <AppButton
            variant="primary"
            :pending="savingPrices"
            :disabled="changedPrices.length === 0 || pricesInvalid"
            @click="savePrices"
          >
            {{
              savingPrices
                ? sk.adminCatalog.pricesSaving
                : sk.adminCatalog.pricesSave.replace('{count}', String(changedPrices.length))
            }}
          </AppButton>
        </div>
      </div>
    </section>

    <!-- Filters -->
    <section
      v-if="visitedTabs.has('filters')"
      v-show="tab === 'filters'"
      :id="tabPanelId('filters')"
      class="admin-catalog__panel"
      role="tabpanel"
      :aria-labelledby="tabId('filters')"
      tabindex="0"
    >
      <p class="admin-catalog__intro">{{ sk.adminClassification.intro }}</p>
      <div class="admin-catalog__classification-lists">
        <ClassificationListEditor
          kind="power-sources"
          :heading="sk.adminClassification.powerSourcesHeading"
          @changed="loadEditorOptions"
        />
        <ClassificationListEditor
          kind="use-areas"
          :heading="sk.adminClassification.useAreasHeading"
          @changed="loadEditorOptions"
        />
      </div>
    </section>

    <SidePanel
      :open="panel === 'edit' && editing !== null"
      :title-text="editing ? sk.adminCatalog.editTitle.replace('{name}', editing.name) : ''"
      :close-disabled="savingEdit || publishing"
      @close="requestClosePanel"
    >
      <template v-if="editing">
        <AppAlert :code="errorCode" />
        <div class="admin-catalog__publish">
          <StateChip
            :tone="editing.published ? 'confirmed' : 'neutral'"
            :label="editing.published ? sk.adminCatalog.published : sk.adminCatalog.unpublished"
          />
          <AppButton
            v-if="!editing.published"
            variant="primary"
            :pending="publishing"
            @click="publish(editing)"
          >
            {{ sk.adminCatalog.publishAction }}
          </AppButton>
          <AppButton
            v-else
            variant="quiet"
            class="admin-catalog__unpublish"
            @click="showUnpublishConfirm = true"
          >
            {{ sk.adminCatalog.unpublishAction }}
          </AppButton>
        </div>
        <AssetTypeEditor
          :key="editing.id"
          :asset-type="editing"
          :power-sources="powerSources"
          :use-areas="useAreas"
          :principal-candidates="principalCandidates"
          @save="saveEdit"
          @dirty-change="editorDirty = $event"
          @images-change="onImagesChange(editing.id, $event)"
        />
      </template>
      <template #footer>
        <div class="admin-catalog__editor-footer">
          <AppButton type="button" variant="quiet" @click="requestClosePanel">
            {{ sk.adminCatalog.cancelAction }}
          </AppButton>
          <AppButton
            type="submit"
            form="asset-type-editor-form"
            variant="primary"
            :pending="savingEdit"
          >
            {{ savingEdit ? sk.adminCatalog.saving : sk.adminCatalog.saveAction }}
          </AppButton>
        </div>
      </template>
    </SidePanel>

    <SidePanel
      :open="panel === 'new'"
      :title-text="sk.adminCatalog.newHeading"
      :close-disabled="creating"
      @close="requestClosePanel"
    >
      <form
        id="asset-type-create-form"
        class="admin-catalog__new-form"
        @submit.prevent="createAssetType"
      >
        <AppAlert :code="errorCode" />
        <AppField :label="sk.adminCatalog.fieldName">
          <template #default="slotProps">
            <input :id="slotProps.id" v-model="form.name" type="text" required />
          </template>
        </AppField>
        <AppField :label="sk.adminCatalog.fieldDescription">
          <template #default="slotProps">
            <input :id="slotProps.id" v-model="form.description" type="text" />
          </template>
        </AppField>
        <div class="admin-catalog__new-prices">
          <AppField :label="sk.adminCatalog.fieldDayRate">
            <template #default="slotProps">
              <input
                :id="slotProps.id"
                v-model="form.dayRateEuros"
                type="number"
                min="0"
                step="0.01"
                required
              />
            </template>
          </AppField>
          <AppField :label="sk.adminCatalog.fieldDeposit">
            <template #default="slotProps">
              <input
                :id="slotProps.id"
                v-model="form.depositEuros"
                type="number"
                min="0"
                step="0.01"
                required
              />
            </template>
          </AppField>
        </div>
        <p class="admin-catalog__intro">{{ sk.adminCatalog.newHint }}</p>
      </form>
      <template #footer>
        <div class="admin-catalog__editor-footer">
          <AppButton type="button" variant="quiet" @click="requestClosePanel">
            {{ sk.adminCatalog.cancelAction }}
          </AppButton>
          <AppButton
            type="submit"
            form="asset-type-create-form"
            variant="primary"
            :pending="creating"
          >
            {{ creating ? sk.adminCatalog.creating : sk.adminCatalog.createAction }}
          </AppButton>
        </div>
      </template>
    </SidePanel>

    <ConfirmAction
      :open="showUnpublishConfirm"
      :title-text="sk.adminCatalog.unpublishConfirmTitle"
      :body-text="sk.adminCatalog.unpublishConfirmBody"
      :confirm-label="sk.adminCatalog.unpublishAction"
      :pending="unpublishing"
      @confirm="confirmUnpublish"
      @close="showUnpublishConfirm = false"
    />
    <ConfirmAction
      :open="showDiscardConfirm"
      :title-text="sk.adminCatalog.discardChangesTitle"
      :body-text="sk.adminCatalog.discardChangesBody"
      :confirm-label="sk.adminCatalog.discardChangesAction"
      @confirm="discardPanelChanges"
      @close="showDiscardConfirm = false"
    />
  </main>
</template>

<style scoped>
.admin-catalog {
  box-sizing: border-box;
  max-width: 1000px;
  margin: 0 auto;
  padding: var(--ht-space-5) var(--ht-space-4) var(--ht-space-7);
  display: flex;
  flex-direction: column;
  gap: var(--ht-space-4);
}

.admin-catalog__head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--ht-space-3);
}

.admin-catalog__title {
  margin: 0;
}

.admin-catalog__editor-footer {
  display: flex;
  justify-content: flex-end;
  gap: var(--ht-space-3);
}

/* Tabs as a segmented strip; the selected one carries the signal edge. */
.admin-catalog__tabs {
  display: flex;
  gap: var(--ht-space-1);
  border-bottom: 1px solid var(--ht-line);
  overflow-x: auto;
}

.admin-catalog__tab {
  flex: none;
  min-height: var(--ht-hit-min);
  padding: 0 var(--ht-space-4);
  border: 0;
  border-bottom: 3px solid transparent;
  background: transparent;
  color: var(--ht-ink-muted);
  font-weight: 600;
  cursor: pointer;
}

.admin-catalog__tab[aria-selected='true'] {
  color: var(--ht-ink);
  border-bottom-color: var(--ht-signal);
}

.admin-catalog__panel {
  display: flex;
  flex-direction: column;
  gap: var(--ht-space-3);
}

.admin-catalog__intro {
  margin: 0;
  color: var(--ht-ink-muted);
}

.admin-catalog__toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  gap: 0 var(--ht-space-4);
}

.admin-catalog__toolbar > :first-child {
  flex: 1 1 260px;
}

.admin-catalog__show {
  display: flex;
  flex-wrap: wrap;
  gap: var(--ht-space-1);
  margin-bottom: var(--ht-space-4);
}

.admin-catalog__show-option {
  min-height: var(--ht-hit-min);
  padding: 0 var(--ht-space-3);
  border: 1px solid var(--ht-line-strong);
  border-radius: var(--ht-radius-card);
  background: var(--ht-surface);
  color: var(--ht-ink);
  font-weight: 600;
  font-size: var(--ht-text-2);
  cursor: pointer;
}

.admin-catalog__show-option[aria-pressed='true'] {
  border-color: var(--ht-ink);
  background: var(--ht-ink);
  color: var(--ht-paper);
}

.admin-catalog__show-count {
  margin-left: var(--ht-space-1);
  font-weight: 400;
  opacity: 0.75;
}

.admin-catalog__list {
  list-style: none;
  margin: 0;
  padding: 0;
  border: 1px solid var(--ht-line);
  border-radius: var(--ht-radius-card);
  background: var(--ht-surface);
}

.admin-catalog__row {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto auto;
  align-items: center;
  gap: var(--ht-space-3);
  padding: var(--ht-space-2) var(--ht-space-3);
}

.admin-catalog__row + .admin-catalog__row {
  border-top: 1px solid var(--ht-line);
}

.admin-catalog__thumb {
  width: var(--ht-space-7);
  height: var(--ht-space-7);
  box-sizing: border-box;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: var(--ht-space-1);
  border-radius: var(--ht-radius-plate);
  background: var(--ht-surface-sunk);
}

.admin-catalog__thumb img {
  display: block;
  min-width: 0;
  min-height: 0;
  width: 100%;
  height: 100%;
  object-fit: contain;
}

.admin-catalog__row-text {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.admin-catalog__row-name {
  font-weight: 600;
  overflow-wrap: anywhere;
}

.admin-catalog__row-meta {
  font-size: var(--ht-text-2);
  color: var(--ht-ink-muted);
}

.admin-catalog__tag {
  margin-left: var(--ht-space-1);
  padding: 0 var(--ht-space-1);
  border: 1px solid var(--ht-line-strong);
  border-radius: var(--ht-radius-plate);
  font-size: var(--ht-text-1);
  font-weight: 400;
  text-transform: uppercase;
  color: var(--ht-ink-muted);
}

.admin-catalog__saved {
  margin: 0;
  color: var(--ht-ok);
  font-size: var(--ht-text-2);
  font-weight: 600;
}

/* Phone: the photo and text on top, the state and the button under them. */
@media (max-width: 599px) {
  .admin-catalog__row {
    grid-template-columns: auto minmax(0, 1fr);
    grid-template-areas:
      'thumb text'
      'chip button';
  }

  .admin-catalog__thumb {
    grid-area: thumb;
  }

  .admin-catalog__row-text {
    grid-area: text;
  }

  .admin-catalog__row > :nth-child(3) {
    grid-area: chip;
    justify-self: start;
  }

  .admin-catalog__row > :nth-child(4) {
    grid-area: button;
    justify-self: end;
  }
}

/* --- Prices --- */

.admin-catalog__price-toolbar {
  display: flex;
  flex-direction: column;
  gap: var(--ht-space-3);
  padding: var(--ht-space-4);
  border: var(--ht-line-width) solid var(--ht-line);
  border-radius: var(--ht-radius-card);
  background: var(--ht-surface);
}

.admin-catalog__price-heading h2 {
  margin: 0;
  font-size: var(--ht-text-4);
}

.admin-catalog__price-heading p {
  margin: var(--ht-space-1) 0 0;
  color: var(--ht-ink-muted);
  font-size: var(--ht-text-2);
}

.admin-catalog__price-tools {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: end;
  gap: var(--ht-space-3);
}

.admin-catalog__price-tools :deep(.app-field) {
  margin-bottom: 0;
}

.admin-catalog__price-summary {
  display: flex;
  align-items: stretch;
  gap: var(--ht-space-2);
}

.admin-catalog__price-summary-stat {
  display: flex;
  align-items: center;
  gap: var(--ht-space-2);
  min-height: var(--ht-hit-min);
  padding: 0 var(--ht-space-3);
  border: var(--ht-line-width) solid var(--ht-line);
  border-radius: var(--ht-radius-card);
  background: var(--ht-paper);
  color: var(--ht-ink-muted);
  font-size: var(--ht-text-2);
  white-space: nowrap;
}

.admin-catalog__price-summary-stat strong {
  color: var(--ht-ink);
  font-family: var(--ht-font-mono);
  font-size: var(--ht-text-4);
}

.admin-catalog__prices {
  display: flex;
  flex-direction: column;
  gap: var(--ht-space-2);
}

.admin-catalog__prices-head,
.admin-catalog__price-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) repeat(3, minmax(132px, 188px));
  align-items: center;
  gap: var(--ht-space-3);
  padding: var(--ht-space-2) var(--ht-space-4);
}

.admin-catalog__prices-head {
  font-family: var(--ht-font-condensed);
  font-weight: 600;
  font-size: var(--ht-text-1);
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--ht-ink-muted);
}

.admin-catalog__price-row {
  min-height: var(--ht-hit-min);
  border: var(--ht-line-width) solid var(--ht-line);
  border-radius: var(--ht-radius-card);
  background: var(--ht-surface);
  transition:
    border-color var(--ht-motion),
    background-color var(--ht-motion),
    box-shadow var(--ht-motion);
}

.admin-catalog__price-row:hover {
  border-color: var(--ht-line-strong);
}

.admin-catalog__price-row input {
  width: 100%;
  box-sizing: border-box;
  text-align: right;
  font-family: var(--ht-font-mono);
}

.admin-catalog__price-row input[aria-invalid='true'] {
  border-color: var(--ht-danger);
}

/* A changed row is marked at its edge until saved. */
.admin-catalog__price-row--changed {
  border-color: var(--ht-signal-deep);
  box-shadow: inset var(--ht-space-1) 0 0 var(--ht-signal);
  background: var(--ht-surface-sunk);
}

.admin-catalog__price-name {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: var(--ht-space-1);
  min-width: 0;
  overflow-wrap: anywhere;
  font-weight: 600;
}

.admin-catalog__price-changed {
  color: var(--ht-signal-deep);
  font-size: var(--ht-text-1);
  font-weight: 600;
}

.admin-catalog__price-empty {
  margin: 0;
  padding: var(--ht-space-5);
  border: var(--ht-line-width) dashed var(--ht-line-strong);
  border-radius: var(--ht-radius-card);
  color: var(--ht-ink-muted);
  text-align: center;
}

/* The column heads label the inputs on a wide screen; on a phone each input
 * carries its own small label under the tool's name. */
.admin-catalog__price-label {
  display: none;
}

@media (max-width: 599px) {
  .admin-catalog__prices-head {
    display: none;
  }

  .admin-catalog__price-tools {
    grid-template-columns: minmax(0, 1fr);
  }

  .admin-catalog__price-summary {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .admin-catalog__price-summary-stat {
    justify-content: center;
    padding: 0 var(--ht-space-2);
  }

  .admin-catalog__price-row {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    padding: var(--ht-space-3);
  }

  .admin-catalog__price-name {
    grid-column: 1 / -1;
    font-weight: 600;
  }

  .admin-catalog__price-cell {
    display: flex;
    flex-direction: column;
    gap: var(--ht-space-1);
  }

  .admin-catalog__price-label {
    display: block;
    font-family: var(--ht-font-condensed);
    font-weight: 600;
    font-size: var(--ht-text-1);
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: var(--ht-ink-muted);
  }
}

@media (prefers-reduced-motion: reduce) {
  .admin-catalog__price-row {
    transition: none;
  }
}

.admin-catalog__prices-bar {
  position: sticky;
  bottom: 0;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--ht-space-2) var(--ht-space-3);
  padding: var(--ht-space-3) var(--ht-space-4) calc(var(--ht-space-3) + var(--ht-safe-bottom));
  border: 1px solid var(--ht-line);
  border-radius: var(--ht-radius-card);
  background: var(--ht-surface);
}

.admin-catalog__prices-bar p {
  margin: 0;
}

.admin-catalog__prices-count {
  color: var(--ht-ink-muted);
  font-size: var(--ht-text-2);
}

.admin-catalog__prices-error {
  color: var(--ht-danger);
  font-size: var(--ht-text-2);
  font-weight: 600;
}

.admin-catalog__prices-actions {
  display: flex;
  gap: var(--ht-space-2);
}

/* --- Filters --- */

.admin-catalog__classification-lists {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--ht-space-5);
}

@media (min-width: 900px) {
  .admin-catalog__classification-lists {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

/* --- Panel content --- */

.admin-catalog__publish {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--ht-space-2);
  margin-bottom: var(--ht-space-4);
  padding: var(--ht-space-3);
  border-radius: var(--ht-radius-card);
  background: var(--ht-surface);
  border: 1px solid var(--ht-line);
}

.admin-catalog__unpublish {
  color: var(--ht-danger);
}

.admin-catalog__new-form {
  display: flex;
  flex-direction: column;
}

.admin-catalog__new-prices {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0 var(--ht-space-3);
}

.admin-catalog__new-form .admin-catalog__intro {
  margin-bottom: var(--ht-space-4);
  font-size: var(--ht-text-2);
}
</style>
