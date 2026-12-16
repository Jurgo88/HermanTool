<script setup lang="ts">
// Náradie (D-88, #353): the AssetTypes and their units in one section —
// formerly Katalóg (S-19) and Kusy a štítky (S-20). The list shows how the
// units of each tool stand (from GET /api/admin/asset-type-units, D-87);
// a tool opens on its own page, /admin/naradie/[id], with the editor and its
// units. Below: the original Katalóg notes, still true.
//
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
import { formatCount, formatMoney } from '~/utils/format'
import { getErrorCode } from '~/utils/error-code'
import type { EditableAssetType } from '~/components/AssetTypeEditor.vue'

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

// D-88 (#353): how the units of one AssetType stand. A tool missing from the
// summary has no unit at all.
interface UnitSummary {
  assetTypeId: number
  rentable: number
  out: number
  toLabel: number
  offline: number
  poolEmpty: boolean
}

// useNuxtApp()/useRequestFetch() must be called synchronously here, at
// the top of setup, before any `await` — that's the only point where
// Nuxt's composable context is guaranteed available. runWithContext()
// below re-establishes it inside the nested async catch handlers.
const handleAuthError = useOperatorAuthError()
const requestFetch = useRequestFetch()
const route = useRoute()

const assetTypes = ref<AssetTypeView[]>([])
const unitSummaries = ref<UnitSummary[]>([])
const powerSources = ref<Entry[]>([])
const useAreas = ref<Entry[]>([])
const errorCode = ref<string | null>(null)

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
    ;[assetTypes.value, unitSummaries.value] = await Promise.all([
      requestFetch<AssetTypeView[]>('/api/catalog/asset-types'),
      requestFetch<UnitSummary[]>('/api/admin/asset-type-units'),
    ])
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

// --- Which screen: the list, or the price table / catalog filters that open
// from its header (D-91). Kept in the address, so a reload keeps it.

type Tab = 'tools' | 'prices' | 'filters'
const tab = computed<Tab>(() => {
  const value = route.query.tab
  return value === 'prices' || value === 'filters' ? value : 'tools'
})

// --- The list: search and a filter by how the units stand (D-88) ---

const NO_UNITS: Omit<UnitSummary, 'assetTypeId'> = {
  rentable: 0,
  out: 0,
  toLabel: 0,
  offline: 0,
  poolEmpty: true,
}
const unitsById = computed(() => new Map(unitSummaries.value.map((s) => [s.assetTypeId, s])))
const unitsOf = (assetType: AssetTypeView) => unitsById.value.get(assetType.id) ?? NO_UNITS

type Show = 'all' | 'rentable' | 'poolEmpty' | 'toLabel' | 'unpublished'
const SHOWS: Show[] = ['all', 'rentable', 'poolEmpty', 'toLabel', 'unpublished']
const search = ref('')
// S-32 links straight to "Bez kusov" and "Čaká na štítok".
const show = ref<Show>(
  SHOWS.includes(route.query.show as Show) ? (route.query.show as Show) : 'all',
)

// Diacritics do not matter when searching: "vrtacka" finds "Vŕtačka".
const fold = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()

const matchesShow = (assetType: AssetTypeView, value: Show) =>
  value === 'all' ||
  (value === 'rentable' && !unitsOf(assetType).poolEmpty) ||
  // D-87: on the web but nothing to rent — a hidden tool is under Skryté.
  (value === 'poolEmpty' && assetType.published && unitsOf(assetType).poolEmpty) ||
  (value === 'toLabel' && unitsOf(assetType).toLabel > 0) ||
  (value === 'unpublished' && !assetType.published)

// D-91 (design of 16 December): the units of a tool as pills — words and a
// glyph, so a pill never says its fact by colour alone.
type ChipTone = 'ok' | 'info' | 'neutral' | 'warn'
function unitChips(assetType: AssetTypeView): { key: string; text: string; tone: ChipTone }[] {
  const units = unitsOf(assetType)
  const chips: { key: string; text: string; tone: ChipTone }[] = []
  const add = (key: keyof typeof sk.adminNaradie.units, count: number, tone: ChipTone) => {
    if (count > 0) {
      chips.push({ key, text: sk.adminNaradie.units[key].replace('{count}', String(count)), tone })
    }
  }
  add('rentable', units.rentable, 'ok')
  add('out', units.out, 'info')
  add('toLabel', units.toLabel, 'neutral')
  add('offline', units.offline, 'neutral')
  if (!assetType.published) {
    chips.push({ key: 'hidden', text: sk.adminNaradie.units.hidden, tone: 'neutral' })
  } else if (units.poolEmpty) {
    chips.push({ key: 'poolEmpty', text: sk.adminNaradie.units.poolEmpty, tone: 'warn' })
  }
  if (assetType.principalIds.length > 0) {
    chips.push({ key: 'accessory', text: sk.adminCatalog.accessoryBadge, tone: 'neutral' })
  }
  return chips
}

// D-93: „Pridať kusy“ in the row of a tool with no unit at all — a count,
// then the tool's page opens with the new labels ready to print (W9 as
// ever: the units wait for their labels).
const hasNoUnits = (assetType: AssetTypeView) => {
  const units = unitsOf(assetType)
  return units.rentable + units.out + units.toLabel + units.offline === 0
}
const quickTarget = ref<AssetTypeView | null>(null)
const quickCount = ref(1)
const quickBusy = ref(false)
watch(quickTarget, () => {
  quickCount.value = 1
})

async function quickAdd() {
  const target = quickTarget.value
  if (!target) return
  errorCode.value = null
  quickBusy.value = true
  try {
    await $fetch('/api/asset-registry/bulk-register', {
      method: 'POST',
      body: { csv: `${target.id},${quickCount.value}` },
    })
    quickTarget.value = null
    await navigateTo({ path: `/admin/naradie/${target.id}`, query: { tab: 'units', print: '1' } })
  } catch (err: unknown) {
    quickTarget.value = null
    await handleFetchError(err)
  } finally {
    quickBusy.value = false
  }
}

// D-87: published tools nobody can rent — the banner's count.
const poolEmptyCount = computed(
  () => assetTypes.value.filter((a) => matchesShow(a, 'poolEmpty')).length,
)

const showOptions = computed(() =>
  SHOWS.map((value) => ({
    value,
    label: sk.adminNaradie.show[value],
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
const panel = ref<'new' | 'bulk' | null>(null)
const creating = ref(false)
// D-88 (#354): adding a tool ends with how many units the Tenant has.
const unitCount = ref(1)

// D-91: several tools' units at once (restored from S-20).
const bulkRegistered = ref<number | null>(null)

function startBulk() {
  errorCode.value = null
  panel.value = 'bulk'
}

async function onBulkRegistered(count: number) {
  panel.value = null
  bulkRegistered.value = count
  show.value = 'toLabel'
  await load()
}

function startNew() {
  errorCode.value = null
  form.name = ''
  form.description = ''
  form.dayRateEuros = ''
  form.depositEuros = ''
  unitCount.value = 1
  panel.value = 'new'
}

const showDiscardConfirm = ref(false)

function closePanel() {
  panel.value = null
  showDiscardConfirm.value = false
  form.name = ''
  form.description = ''
  form.dayRateEuros = ''
  form.depositEuros = ''
}

const panelDirty = computed(() => {
  if (panel.value === 'new') {
    return [form.name, form.description, form.dayRateEuros, form.depositEuros].some(
      (value) => String(value).length > 0,
    )
  }
  return false
})

function requestClosePanel() {
  if (creating.value) return
  if (panelDirty.value) {
    showDiscardConfirm.value = true
    return
  }
  closePanel()
}

function discardPanelChanges() {
  closePanel()
}

// D-88 (#354): create the AssetType, then register its units through Asset
// Registry's own route — two contexts, two requests (D-02). The units wait
// for their labels (W9); the tool opens on Kusy with them ready to print. If
// registering fails, the tool exists and its Kusy tab offers the count again.
async function createAssetType() {
  errorCode.value = null
  creating.value = true
  try {
    const created = await $fetch<{ id: number }>('/api/catalog/asset-types', {
      method: 'POST',
      body: {
        name: form.name,
        description: form.description,
        dayRate: { amount: toMinorUnits(form.dayRateEuros), currency: 'EUR' },
        depositAmount: { amount: toMinorUnits(form.depositEuros), currency: 'EUR' },
      },
    })
    let registered = true
    try {
      await $fetch('/api/asset-registry/bulk-register', {
        method: 'POST',
        body: { csv: `${created.id},${unitCount.value}` },
      })
    } catch {
      registered = false
    }
    closePanel()
    await navigateTo({
      path: `/admin/naradie/${created.id}`,
      query: { tab: 'units', ...(registered ? { print: '1' } : {}) },
    })
  } catch (err: unknown) {
    await handleFetchError(err)
  } finally {
    creating.value = false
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

// #318 (C-30): an old ?edit link opens the tool's own page (D-88).
if (route.query.edit !== undefined && Number.isInteger(Number(route.query.edit))) {
  await navigateTo(`/admin/naradie/${Number(route.query.edit)}`, { replace: true })
}
</script>

<template>
  <main class="admin-catalog">
    <!-- The price table and the catalog filters open from the header (D-91). -->
    <NuxtLink v-if="tab !== 'tools'" to="/admin/naradie" class="admin-catalog__back">{{
      sk.adminNaradie.backToList
    }}</NuxtLink>
    <header class="admin-catalog__head">
      <div class="admin-catalog__head-text">
        <h1 class="admin-catalog__title">
          {{ tab === 'tools' ? sk.adminNaradie.title : sk.adminNaradie.pageTitles[tab] }}
        </h1>
        <p v-if="tab === 'tools'" class="admin-catalog__lead">
          {{
            sk.adminNaradie.lead
              .replace('{count}', String(assetTypes.length))
              .replace('{empty}', String(poolEmptyCount))
          }}
        </p>
      </div>
      <div v-if="tab === 'tools'" class="admin-catalog__head-actions">
        <RowAction to="/admin/naradie?tab=prices">{{ sk.adminNaradie.pricesLink }}</RowAction>
        <RowAction to="/admin/naradie?tab=filters">{{ sk.adminNaradie.filtersLink }}</RowAction>
        <AppButton variant="secondary" @click="startBulk">{{
          sk.adminNaradie.bulkAction
        }}</AppButton>
        <AppButton variant="primary" @click="startNew">{{ sk.adminNaradie.newAction }}</AppButton>
      </div>
    </header>

    <AppAlert :code="errorCode" />

    <!-- Tools -->
    <section v-if="tab === 'tools'" class="admin-catalog__panel">
      <p v-if="bulkRegistered !== null" class="admin-catalog__notice" role="status">
        {{
          sk.adminNaradie.bulkDone.replace(
            '{count}',
            formatCount(bulkRegistered, sk.adminAssetRegistry.unitCount),
          )
        }}
      </p>

      <!-- D-87: a published tool nobody can rent is "Momentálne nedostupné" on the web. -->
      <div v-if="poolEmptyCount > 0" class="admin-catalog__banner" role="status">
        <svg
          class="admin-catalog__banner-icon"
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          aria-hidden="true"
        >
          <path d="M12 3 2 20h20L12 3z" />
          <path d="M12 10v4M12 17v.5" />
        </svg>
        <p>
          <strong>{{
            sk.adminNaradie.poolEmptyBanner.replace('{count}', String(poolEmptyCount))
          }}</strong>
          {{ sk.adminNaradie.poolEmptyBannerHint }}
        </p>
        <AppButton variant="secondary" @click="show = 'poolEmpty'">
          {{ sk.adminNaradie.poolEmptyShowAction }}
        </AppButton>
      </div>

      <div class="admin-catalog__toolbar">
        <label class="admin-catalog__search">
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            aria-hidden="true"
          >
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-4-4" />
          </svg>
          <span class="admin-catalog__visually-hidden">{{ sk.adminCatalog.searchLabel }}</span>
          <input
            v-model="search"
            type="search"
            autocomplete="off"
            :placeholder="sk.adminNaradie.searchPlaceholder"
          />
        </label>
        <div class="admin-catalog__show" role="group" :aria-label="sk.adminNaradie.showLabel">
          <button
            v-for="option in showOptions"
            :key="option.value"
            type="button"
            class="admin-catalog__show-option"
            :aria-pressed="show === option.value"
            @click="show = option.value"
          >
            {{
              sk.adminNaradie.showWithCount
                .replace('{label}', option.label)
                .replace('{count}', String(option.count))
            }}
          </button>
        </div>
      </div>

      <EmptyState v-if="visible.length === 0" :message="sk.adminCatalog.noMatch" />
      <div v-else class="admin-catalog__table" role="table" :aria-label="sk.adminNaradie.title">
        <div class="admin-catalog__table-head" role="row">
          <span class="admin-catalog__col-name" role="columnheader">{{
            sk.adminNaradie.columns.tool
          }}</span>
          <span class="admin-catalog__col-price" role="columnheader">{{
            sk.adminNaradie.columns.price
          }}</span>
          <span class="admin-catalog__col-units" role="columnheader">{{
            sk.adminNaradie.columns.units
          }}</span>
          <span class="admin-catalog__col-action" role="columnheader"></span>
        </div>
        <!-- The row opens the tool (its name is a link stretched over the row);
          a tool with no unit offers „Pridať kusy“ right here (D-93). -->
        <div
          v-for="assetType in visible"
          :key="assetType.id"
          class="admin-catalog__trow"
          role="row"
        >
          <span class="admin-catalog__col-name" role="cell">
            <span class="admin-catalog__tthumb" aria-hidden="true">
              <img
                v-if="assetType.imageUrl"
                :src="assetType.imageUrl"
                alt=""
                width="96"
                height="96"
                loading="lazy"
              />
              <svg
                v-else
                class="admin-catalog__placeholder"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="1.6"
                aria-hidden="true"
              >
                <path
                  d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.6 2.6-2.4-.6-.6-2.4z"
                />
              </svg>
            </span>
            <NuxtLink :to="`/admin/naradie/${assetType.id}`" class="admin-catalog__tname">{{
              assetType.name
            }}</NuxtLink>
          </span>
          <span class="admin-catalog__col-price" role="cell">{{
            sk.adminCatalog.perDay.replace('{amount}', formatMoney(assetType.dayRate))
          }}</span>
          <span class="admin-catalog__col-units" role="cell">
            <span
              v-for="chip in unitChips(assetType)"
              :key="chip.key"
              class="admin-catalog__pill"
              :class="`admin-catalog__pill--${chip.tone}`"
              >{{ chip.text }}</span
            >
          </span>
          <span class="admin-catalog__col-action" role="cell">
            <RowAction
              v-if="hasNoUnits(assetType)"
              tone="primary"
              class="admin-catalog__quick"
              :aria-label="sk.adminNaradie.quickAddFor.replace('{name}', assetType.name)"
              @click="quickTarget = assetType"
              >{{ sk.adminNaradie.quickAddAction }}</RowAction
            >
          </span>
        </div>
      </div>
    </section>

    <!-- Prices -->
    <section v-if="tab === 'prices'" class="admin-catalog__panel">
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
    <section v-if="tab === 'filters'" class="admin-catalog__panel">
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

    <AppDialog
      :open="quickTarget !== null"
      :title-text="sk.adminNaradie.quickAddTitle"
      class="admin-catalog__quick-dialog"
      @close="quickTarget = null"
    >
      <form v-if="quickTarget" class="admin-catalog__quick-form" @submit.prevent="quickAdd">
        <h2 class="admin-catalog__quick-title">{{ sk.adminNaradie.quickAddTitle }}</h2>
        <p class="admin-catalog__quick-name">{{ quickTarget.name }}</p>
        <label for="naradie-quick-count">{{ sk.adminNaradie.newUnitsLabel }}</label>
        <QuantityStepper
          id="naradie-quick-count"
          v-model="quickCount"
          :min="1"
          :max="50"
          :decrease-label="sk.adminAssetRegistry.quantityDecrease"
          :increase-label="sk.adminAssetRegistry.quantityIncrease"
        />
        <p class="admin-catalog__quick-hint">{{ sk.adminNaradie.quickAddHint }}</p>
        <div class="admin-catalog__quick-actions">
          <AppButton
            type="button"
            variant="secondary"
            :disabled="quickBusy"
            @click="quickTarget = null"
          >
            {{ sk.noShowResolve.back }}
          </AppButton>
          <AppButton type="submit" :pending="quickBusy">
            {{ sk.adminNaradie.quickAddSubmit.replace('{count}', String(quickCount)) }}
          </AppButton>
        </div>
      </form>
    </AppDialog>

    <!-- D-91: several tools' units at once, restored from S-20. -->
    <SidePanel
      :open="panel === 'bulk'"
      :title-text="sk.adminNaradie.bulkHeading"
      @close="panel = null"
    >
      <BulkUnitRegistration
        v-if="panel === 'bulk'"
        :asset-types="assetTypes"
        @registered="onBulkRegistered"
      />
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
        <!-- D-88 (#354): the last step — without a unit, nobody can rent it. -->
        <div class="admin-catalog__new-units">
          <label for="naradie-new-unit-count">{{ sk.adminNaradie.newUnitsLabel }}</label>
          <QuantityStepper
            id="naradie-new-unit-count"
            v-model="unitCount"
            :min="1"
            :max="50"
            :decrease-label="sk.adminAssetRegistry.quantityDecrease"
            :increase-label="sk.adminAssetRegistry.quantityIncrease"
            aria-describedby="naradie-new-unit-hint"
          />
          <p id="naradie-new-unit-hint" class="admin-catalog__intro">
            {{ sk.adminNaradie.newUnitsHint }}
          </p>
        </div>
        <p class="admin-catalog__intro">{{ sk.adminNaradie.newHint }}</p>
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
  max-width: var(--ht-admin-page-width);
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
  align-items: center;
  gap: var(--ht-space-3);
}

.admin-catalog__show {
  display: flex;
  flex-wrap: wrap;
  gap: var(--ht-space-2);
}

/* D-91: the design's filter pills; pressed is the dark fill. */
.admin-catalog__show-option {
  min-height: var(--ht-hit-min);
  padding: 0 var(--ht-space-4);
  border: var(--ht-line-width) solid var(--ht-line);
  border-radius: var(--ht-radius-pill);
  background: var(--ht-surface);
  color: var(--ht-ink);
  font: inherit;
  font-weight: 500;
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

.admin-catalog__lead {
  margin: var(--ht-space-1) 0 0;
  color: var(--ht-ink-muted);
}

/* D-87: published tools without a unit — a warning, not an error. */
.admin-catalog__banner {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--ht-space-4);
  padding: var(--ht-space-3) var(--ht-space-4);
  border: var(--ht-line-width) solid var(--ht-warn);
  border-radius: var(--ht-radius-card);
  background: var(--ht-warn-wash);
  color: var(--ht-ink);
}

.admin-catalog__banner-icon {
  flex: none;
  color: var(--ht-warn);
}

/* --- D-91: header, search and the list as the design of 16 December --- */

.admin-catalog__back {
  align-self: flex-start;
  font-size: var(--ht-text-2);
  color: var(--ht-brand);
  text-decoration: none;
}

.admin-catalog__head-text {
  flex: 1 1 24rem;
}

.admin-catalog__title {
  font-size: var(--ht-text-6);
  font-weight: 600;
}

.admin-catalog__head-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--ht-space-3);
}

.admin-catalog__head-link {
  color: var(--ht-brand);
  font-size: var(--ht-text-2);
  font-weight: 600;
}

.admin-catalog__notice {
  margin: 0;
  padding: var(--ht-space-3) var(--ht-space-4);
  border-radius: var(--ht-radius-card);
  background: var(--ht-info-wash);
  color: var(--ht-info);
  font-weight: 600;
}

.admin-catalog__search {
  flex: 1 1 18rem;
  display: flex;
  align-items: center;
  gap: var(--ht-space-2);
  min-height: var(--ht-hit-min);
  padding: 0 var(--ht-space-3);
  border: var(--ht-line-width) solid var(--ht-line);
  border-radius: var(--ht-radius-card);
  background: var(--ht-surface);
  color: var(--ht-ink-muted);
}

.admin-catalog__search:focus-within {
  outline: var(--ht-focus-ring-width) solid var(--ht-signal-deep);
  outline-offset: var(--ht-focus-ring-offset);
}

.admin-catalog__search input {
  flex: 1;
  min-width: 0;
  border: 0;
  outline: 0;
  background: transparent;
  color: var(--ht-ink);
  font: inherit;
}

.admin-catalog__visually-hidden {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}

.admin-catalog__table {
  overflow: hidden;
  border: var(--ht-line-width) solid var(--ht-line);
  border-radius: var(--ht-radius-card);
  background: var(--ht-surface);
}

.admin-catalog__table-head,
.admin-catalog__trow {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--ht-space-4);
  padding: var(--ht-space-3) var(--ht-space-5);
}

.admin-catalog__table-head {
  padding-block: var(--ht-space-2);
  color: var(--ht-ink-muted);
  font-size: var(--ht-text-1);
}

.admin-catalog__trow {
  border-top: var(--ht-line-width) solid var(--ht-surface-sunk);
  color: var(--ht-ink);
  text-decoration: none;
}

.admin-catalog__trow:hover {
  background: var(--ht-paper);
}

.admin-catalog__trow:focus-visible {
  outline: var(--ht-focus-ring-width) solid var(--ht-signal-deep);
  outline-offset: calc(-1 * var(--ht-focus-ring-width));
}

.admin-catalog__col-name {
  flex: 1 1 20rem;
  display: flex;
  align-items: center;
  gap: var(--ht-space-3);
  min-width: 0;
}

.admin-catalog__col-price {
  flex: 0 0 7rem;
}

.admin-catalog__col-units {
  flex: 0 1 24rem;
  display: flex;
  flex-wrap: wrap;
  gap: var(--ht-space-2);
}

.admin-catalog__tthumb {
  flex: none;
  width: 48px;
  height: 48px;
  border-radius: var(--ht-radius-card);
  background: var(--ht-surface-sunk);
  overflow: hidden;
}

.admin-catalog__tthumb {
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--ht-line-strong);
}

.admin-catalog__placeholder {
  width: 24px;
  height: 24px;
}

.admin-catalog__tthumb img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.admin-catalog__trow {
  position: relative;
}

/* The name's link covers the row; the row's own action sits above it. */
.admin-catalog__tname {
  font-weight: 500;
  overflow-wrap: anywhere;
  color: inherit;
  text-decoration: none;
}

.admin-catalog__tname::after {
  content: '';
  position: absolute;
  inset: 0;
}

.admin-catalog__tname:focus-visible {
  outline: none;
}

.admin-catalog__trow:has(.admin-catalog__tname:focus-visible) {
  outline: var(--ht-focus-ring-width) solid var(--ht-signal-deep);
  outline-offset: calc(-1 * var(--ht-focus-ring-width));
}

.admin-catalog__col-action {
  flex: 0 0 9rem;
  display: flex;
  justify-content: flex-end;
}

.admin-catalog__quick {
  position: relative;
  z-index: 1;
}

dialog.admin-catalog__quick-dialog {
  width: min(24rem, calc(100vw - var(--ht-space-6)));
  padding: var(--ht-space-5);
}

.admin-catalog__quick-form {
  display: flex;
  flex-direction: column;
  gap: var(--ht-space-3);
}

.admin-catalog__quick-title {
  margin: 0;
  font-size: var(--ht-text-4);
}

.admin-catalog__quick-name {
  margin: 0;
  font-weight: 600;
}

.admin-catalog__quick-hint {
  margin: 0;
  color: var(--ht-ink-muted);
  font-size: var(--ht-text-2);
}

.admin-catalog__quick-actions {
  display: flex;
  justify-content: flex-end;
  gap: var(--ht-space-2);
}

/* Pills: a wash with its own ink, the words carry the fact (never colour alone). */
.admin-catalog__pill {
  padding: 3px 10px;
  border-radius: var(--ht-radius-pill);
  font-size: var(--ht-text-1);
  white-space: nowrap;
}

.admin-catalog__pill--ok {
  background: var(--ht-ok-wash);
  color: var(--ht-ok);
}

.admin-catalog__pill--info {
  background: var(--ht-info-wash);
  color: var(--ht-info);
}

.admin-catalog__pill--neutral {
  background: var(--ht-surface-sunk);
  color: var(--ht-ink-muted);
}

/* Phone: no column heads, the filters scroll sideways in one row. */
@media (max-width: 640px) {
  .admin-catalog__table-head {
    display: none;
  }

  .admin-catalog__trow {
    padding: var(--ht-space-3) var(--ht-space-4);
    gap: var(--ht-space-2) var(--ht-space-3);
  }

  .admin-catalog__col-price {
    flex: 0 0 auto;
    color: var(--ht-ink-muted);
    font-size: var(--ht-text-2);
  }

  .admin-catalog__show {
    flex-wrap: nowrap;
    overflow-x: auto;
    scrollbar-width: none;
    width: 100%;
  }

  .admin-catalog__show-option {
    flex: none;
    white-space: nowrap;
  }
}

.admin-catalog__pill--warn {
  background: var(--ht-warn-wash);
  color: var(--ht-warn-ink);
  font-weight: 600;
}

.admin-catalog__banner p {
  flex: 1 1 24rem;
  margin: 0;
}

a.admin-catalog__row-name {
  color: inherit;
  text-decoration: none;
}

a.admin-catalog__row-name:hover {
  text-decoration: underline;
}

.admin-catalog__units {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--ht-space-1) var(--ht-space-3);
  font-size: var(--ht-text-2);
}

.admin-catalog__unit-count {
  white-space: nowrap;
}

.admin-catalog__open {
  font-weight: 600;
  white-space: nowrap;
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

.admin-catalog__new-units {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--ht-space-2) var(--ht-space-4);
  padding-top: var(--ht-space-3);
  border-top: var(--ht-line-width) solid var(--ht-line);
}

.admin-catalog__new-units label {
  font-weight: 600;
}

.admin-catalog__new-units p {
  flex-basis: 100%;
  margin: 0;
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
