<script setup lang="ts">
// Náradie detail (D-93, D-88, D-87, W9, FR-37, FR-25; S-19 + S-20): one
// AssetType on its own page in two parts — Základné, what makes it rentable
// (name, day and hourly rates, deposit — and its units, C-33), and Stránka
// na webe, how a Visitor sees it (description and classification, content,
// photographs, related tools). Every card saves on its own and sends only
// its own fields. The header says how the tool stands on the web (D-87);
// publishing and hiding stay here, hiding behind ConfirmAction (C-19).
import { sk } from '~/i18n/sk'
import { formatMoney } from '~/utils/format'
import { getErrorCode } from '~/utils/error-code'
import type { EditableAssetType, EditorPart } from '~/components/AssetTypeEditor.vue'
import type { CatalogImageView } from '~/components/CatalogImageGallery.vue'

definePageMeta({ layout: 'admin' })

interface AssetTypeView extends EditableAssetType {
  published: boolean
  // D-67: null = day rental only.
  hourlyRate: { amount: number; currency: string } | null
}

interface Entry {
  id: number
  label: string
}

interface UnitSummary {
  assetTypeId: number
  poolEmpty: boolean
}

const handleAuthError = useOperatorAuthError()
const requestFetch = useRequestFetch()
const route = useRoute()
const router = useRouter()

const assetTypeId = Number(route.params.id)
const assetTypes = ref<AssetTypeView[]>([])
const powerSources = ref<Entry[]>([])
const useAreas = ref<Entry[]>([])
const poolEmpty = ref(true)
const unitCount = ref<number | null>(null)
const status = ref<'loading' | 'loaded' | 'error'>('loading')
const errorCode = ref<string | null>(null)

async function onError(err: unknown) {
  if ((await handleAuthError(err)) !== 'unhandled') return
  errorCode.value = getErrorCode(err) ?? 'UNKNOWN'
}

async function load() {
  try {
    const [types, power, areas, units] = await Promise.all([
      requestFetch<AssetTypeView[]>('/api/catalog/asset-types'),
      requestFetch<Entry[]>('/api/catalog/classification/power-sources'),
      requestFetch<Entry[]>('/api/catalog/classification/use-areas'),
      requestFetch<UnitSummary[]>('/api/admin/asset-type-units'),
    ])
    assetTypes.value = types
    powerSources.value = power
    useAreas.value = areas
    poolEmpty.value = units.find((u) => u.assetTypeId === assetTypeId)?.poolEmpty ?? true
    status.value = 'loaded'
  } catch (err: unknown) {
    status.value = 'error'
    await onError(err)
  }
}

await load()

const assetType = computed(() => assetTypes.value.find((a) => a.id === assetTypeId) ?? null)

if (status.value === 'loaded' && !assetType.value) {
  throw createError({ statusCode: 404, statusMessage: 'Not found', fatal: true })
}

const principalCandidates = computed(() =>
  assetTypes.value
    .filter((candidate) => candidate.id !== assetTypeId && candidate.principalIds.length === 0)
    .map(({ id, name }) => ({ id, name })),
)

// D-87: what a Visitor sees — hidden, "Momentálne nedostupné", or rentable.
const webState = computed<'hidden' | 'poolEmpty' | 'available'>(() => {
  if (!assetType.value?.published) return 'hidden'
  return poolEmpty.value ? 'poolEmpty' : 'available'
})

// --- Tabs, kept in the address (D-93): what makes the tool rentable, and
// how its page looks on the web. ?tab=units (from "+ Pridať náradie")
// opens Základné, where the units are.

const TABS = ['basics', 'web'] as const
type Tab = (typeof TABS)[number]
const tab = computed<Tab>(() => (route.query.tab === 'web' ? 'web' : 'basics'))
// D-88 (#354): opened right after "+ Pridať náradie" registered its units.
const printOnOpen = route.query.print === '1'

function tabId(value: Tab) {
  return `naradie-detail-tab-${value}`
}

async function setTab(next: Tab, moveFocus = false) {
  await router.replace({
    query: { ...route.query, tab: next === 'basics' ? undefined : next, print: undefined },
  })
  if (moveFocus) {
    await nextTick()
    document.getElementById(tabId(next))?.focus()
  }
}

function onTabKeydown(event: KeyboardEvent) {
  if (!['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(event.key)) return
  event.preventDefault()
  const next: Tab =
    event.key === 'Home'
      ? 'basics'
      : event.key === 'End'
        ? 'web'
        : tab.value === 'basics'
          ? 'web'
          : 'basics'
  void setTab(next, true)
}

// --- Cards, each with its own save (D-93). Each card sends only its own
// fields (the PATCH is partial), so saving one never overwrites another
// card's unsaved edits; only the saved card is re-read.

type CardPart = Exclude<EditorPart, 'photos'>
const CARD_FIELDS: Record<CardPart, string[]> = {
  essentials: ['name', 'dayRate', 'depositAmount'],
  description: ['description', 'powerSourceId', 'useAreaIds'],
  content: ['includedContents', 'handlingNotice', 'specifications'],
  related: ['principalIds', 'compatibleIds'],
}
const CARDS = Object.keys(CARD_FIELDS) as CardPart[]
const blank = <T,>(value: T) =>
  Object.fromEntries(CARDS.map((part) => [part, value])) as Record<CardPart, T>

const saving = reactive(blank(false))
const saved = reactive(blank(false))
const dirty = reactive(blank(false))
const editorKeys = reactive(blank(0))

function onDirty(part: CardPart, value: boolean) {
  dirty[part] = value
  if (value) saved[part] = false
}

// D-67: the hourly rate has its own endpoint (the partial PATCH cannot
// clear a value); it lives on the essentials card. Empty = by the day only.
const hourlyEuros = ref('')
const hourlyFrom = (view: AssetTypeView | null) =>
  view?.hourlyRate ? (view.hourlyRate.amount / 100).toFixed(2).replace('.', ',') : ''
watch(
  assetType,
  (view) => {
    if (!saving.essentials) hourlyEuros.value = hourlyFrom(view)
  },
  { immediate: true },
)
const hourlyValid = computed(() => {
  const value = String(hourlyEuros.value).trim().replace(',', '.')
  return value === '' || (/^\d+(\.\d{1,2})?$/.test(value) && Number(value) > 0)
})
const hourlyDirty = computed(
  () =>
    String(hourlyEuros.value).trim().replace(',', '.') !==
    hourlyFrom(assetType.value).replace(',', '.'),
)
const essentialsDirty = computed(() => dirty.essentials || hourlyDirty.value)

async function save(part: CardPart, body: Record<string, unknown>) {
  errorCode.value = null
  saved[part] = false
  saving[part] = true
  try {
    const own = Object.fromEntries(
      Object.entries(body).filter(([key]) => CARD_FIELDS[part].includes(key)),
    )
    if (part !== 'essentials' || dirty.essentials) {
      await $fetch(`/api/catalog/asset-types/${assetTypeId}`, { method: 'PATCH', body: own })
    }
    if (part === 'essentials' && hourlyDirty.value) {
      if (!hourlyValid.value) return
      const value = String(hourlyEuros.value).trim().replace(',', '.')
      await $fetch(`/api/catalog/asset-types/${assetTypeId}/hourly-rate`, {
        method: 'PUT',
        body: {
          hourlyRate:
            value === '' ? null : { amount: Math.round(Number(value) * 100), currency: 'EUR' },
        },
      })
    }
    await load()
    hourlyEuros.value = hourlyFrom(assetType.value)
    editorKeys[part] += 1
    dirty[part] = false
    saved[part] = true
  } catch (err: unknown) {
    await onError(err)
  } finally {
    saving[part] = false
  }
}

// A failed check names the card; its tab opens and the browser points at the field.
function onInvalid(part: EditorPart) {
  void setTab(part === 'essentials' ? 'basics' : 'web')
}

// D-78: images are saved by the gallery itself; the header's photo follows.
function onImagesChange(images: CatalogImageView[]) {
  if (assetType.value) assetType.value.imageUrl = images[0]?.url ?? null
}

// --- Publishing and hiding ---

const publishing = ref(false)
const showUnpublishConfirm = ref(false)

async function publish() {
  errorCode.value = null
  publishing.value = true
  try {
    await $fetch(`/api/catalog/asset-types/${assetTypeId}/publish`, { method: 'POST' })
    await load()
  } catch (err: unknown) {
    await onError(err)
  } finally {
    publishing.value = false
  }
}

async function confirmUnpublish() {
  errorCode.value = null
  publishing.value = true
  try {
    await $fetch(`/api/catalog/asset-types/${assetTypeId}/unpublish`, { method: 'POST' })
    showUnpublishConfirm.value = false
    await load()
  } catch (err: unknown) {
    await onError(err)
  } finally {
    publishing.value = false
  }
}

// A unit added, labelled or cancelled may change the web state (D-87).
async function onUnitsChange(count: number) {
  const changed = unitCount.value !== null && unitCount.value !== count
  unitCount.value = count
  if (changed) await load()
}
</script>

<template>
  <main class="naradie-detail">
    <div class="naradie-detail__screen">
      <NuxtLink to="/admin/naradie" class="naradie-detail__back">{{
        sk.adminNaradie.backToListArrow
      }}</NuxtLink>
      <AppAlert :code="errorCode" />

      <template v-if="assetType">
        <header class="naradie-detail__head">
          <span class="naradie-detail__thumb" aria-hidden="true">
            <img
              v-if="assetType.imageUrl"
              :src="assetType.imageUrl"
              alt=""
              width="144"
              height="144"
            />
            <svg
              v-else
              class="naradie-detail__placeholder"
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
          <div class="naradie-detail__title-block">
            <h1 class="naradie-detail__title">{{ assetType.name }}</h1>
            <p class="naradie-detail__meta">
              {{ sk.adminCatalog.perDay.replace('{amount}', formatMoney(assetType.dayRate)) }} ·
              {{
                sk.adminCatalog.depositMeta.replace(
                  '{amount}',
                  formatMoney(assetType.depositAmount),
                )
              }}
              <template v-if="assetType.principalIds.length > 0">
                · {{ sk.adminCatalog.accessoryBadge }}
              </template>
              ·
              <span :class="`naradie-detail__web naradie-detail__web--${webState}`">{{
                sk.adminNaradie.webStates[webState]
              }}</span>
            </p>
          </div>
          <div class="naradie-detail__head-actions">
            <a
              v-if="assetType.published"
              :href="`/naradie/${assetType.id}`"
              target="_blank"
              rel="noopener"
              class="naradie-detail__web-link"
            >
              {{ sk.adminNaradie.viewOnWeb }}
            </a>
            <AppButton
              v-if="!assetType.published"
              variant="primary"
              :pending="publishing"
              @click="publish"
            >
              {{ sk.adminCatalog.publishAction }}
            </AppButton>
            <AppButton
              v-else
              variant="quiet"
              class="naradie-detail__unpublish"
              :disabled="publishing"
              @click="showUnpublishConfirm = true"
            >
              {{ sk.adminNaradie.hideAction }}
            </AppButton>
          </div>
        </header>

        <div class="naradie-detail__tabs" role="tablist" :aria-label="sk.adminNaradie.tabsLabel">
          <button
            v-for="section in TABS"
            :id="tabId(section)"
            :key="section"
            type="button"
            role="tab"
            class="naradie-detail__tab"
            :aria-controls="`${tabId(section)}-panel`"
            :aria-selected="tab === section"
            :tabindex="tab === section ? 0 : -1"
            @click="setTab(section)"
            @keydown="onTabKeydown"
          >
            {{ sk.adminNaradie.tabs[section] }}
          </button>
        </div>

        <!-- Základné: what makes the tool rentable — name, prices, units. -->
        <div
          v-show="tab === 'basics'"
          :id="`${tabId('basics')}-panel`"
          class="naradie-detail__basics"
          role="tabpanel"
          :aria-labelledby="tabId('basics')"
        >
          <section class="naradie-detail__card" aria-labelledby="naradie-card-essentials">
            <h2 id="naradie-card-essentials" class="naradie-detail__card-title">
              {{ sk.adminNaradie.cards.essentials }}
            </h2>
            <AssetTypeEditor
              :key="`essentials-${editorKeys.essentials}`"
              form-id="naradie-form-essentials"
              part="essentials"
              :asset-type="assetType"
              :power-sources="powerSources"
              :use-areas="useAreas"
              :principal-candidates="principalCandidates"
              @save="save('essentials', $event)"
              @dirty-change="onDirty('essentials', $event)"
              @invalid-part="onInvalid"
            />
            <label class="naradie-detail__field">
              <span class="naradie-detail__field-label">{{ sk.adminNaradie.hourlyLabel }}</span>
              <input
                v-model="hourlyEuros"
                type="text"
                inputmode="decimal"
                :aria-invalid="!hourlyValid"
                :placeholder="sk.adminNaradie.hourlyPlaceholder"
              />
              <span
                class="naradie-detail__field-hint"
                :class="{ 'naradie-detail__field-hint--error': !hourlyValid }"
              >
                {{ hourlyValid ? sk.adminNaradie.hourlyHint : sk.adminNaradie.hourlyInvalid }}
              </span>
            </label>
            <div class="naradie-detail__save">
              <p v-if="essentialsDirty" class="naradie-detail__unsaved">
                {{ sk.adminNaradie.unsaved }}
              </p>
              <p v-else-if="saved.essentials" class="naradie-detail__saved" role="status">
                {{ sk.adminCatalog.saved }}
              </p>
              <AppButton
                type="submit"
                form="naradie-form-essentials"
                :pending="saving.essentials"
                :disabled="!essentialsDirty || !hourlyValid"
              >
                {{ sk.adminCatalog.saveAction }}
              </AppButton>
            </div>
          </section>

          <AssetTypeUnits
            class="naradie-detail__units"
            :asset-type-id="assetType.id"
            :asset-type-name="assetType.name"
            :print-on-open="printOnOpen"
            @change="onUnitsChange"
          />
        </div>

        <!-- Stránka na webe: how the tool is presented to a Visitor. -->
        <div
          v-show="tab === 'web'"
          :id="`${tabId('web')}-panel`"
          class="naradie-detail__web-cards"
          role="tabpanel"
          :aria-labelledby="tabId('web')"
        >
          <section
            v-for="part in ['description', 'content', 'photos', 'related'] as const"
            :key="part"
            class="naradie-detail__card"
            :aria-labelledby="`naradie-card-${part}`"
          >
            <header class="naradie-detail__card-head">
              <h2 :id="`naradie-card-${part}`" class="naradie-detail__card-title">
                {{ sk.adminNaradie.cards[part] }}
              </h2>
              <p v-if="part !== 'photos'" class="naradie-detail__card-hint">
                {{ sk.adminNaradie.cardHints[part] }}
              </p>
            </header>
            <AssetTypeEditor
              :key="`${part}-${part === 'photos' ? 0 : editorKeys[part]}`"
              :form-id="`naradie-form-${part}`"
              :part="part"
              :asset-type="assetType"
              :power-sources="powerSources"
              :use-areas="useAreas"
              :principal-candidates="principalCandidates"
              @save="part !== 'photos' && save(part, $event)"
              @dirty-change="part !== 'photos' && onDirty(part, $event)"
              @images-change="onImagesChange"
              @invalid-part="onInvalid"
            />
            <div v-if="part !== 'photos'" class="naradie-detail__save">
              <p v-if="dirty[part]" class="naradie-detail__unsaved">
                {{ sk.adminNaradie.unsaved }}
              </p>
              <p v-else-if="saved[part]" class="naradie-detail__saved" role="status">
                {{ sk.adminCatalog.saved }}
              </p>
              <AppButton
                type="submit"
                :form="`naradie-form-${part}`"
                :pending="saving[part]"
                :disabled="!dirty[part]"
              >
                {{ sk.adminCatalog.saveAction }}
              </AppButton>
            </div>
          </section>
        </div>
      </template>
    </div>

    <ConfirmAction
      :open="showUnpublishConfirm"
      :title-text="sk.adminCatalog.unpublishConfirmTitle"
      :body-text="sk.adminCatalog.unpublishConfirmBody"
      :confirm-label="sk.adminCatalog.unpublishAction"
      :pending="publishing"
      @confirm="confirmUnpublish"
      @close="showUnpublishConfirm = false"
    />
  </main>
</template>

<style scoped>
.naradie-detail {
  box-sizing: border-box;
  max-width: var(--ht-admin-page-width);
  margin: 0 auto;
  padding: var(--ht-space-5) var(--ht-space-4) var(--ht-space-7);
  display: flex;
  flex-direction: column;
  gap: var(--ht-space-4);
}

.naradie-detail__screen {
  display: flex;
  flex-direction: column;
  gap: var(--ht-space-4);
}

.naradie-detail__back {
  align-self: flex-start;
  font-size: var(--ht-text-2);
  color: var(--ht-brand);
  text-decoration: none;
}

.naradie-detail__head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--ht-space-4);
}

.naradie-detail__thumb {
  flex: none;
  width: 72px;
  height: 72px;
  border-radius: var(--ht-radius-card);
  background: var(--ht-surface-sunk);
  overflow: hidden;
}

.naradie-detail__thumb {
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--ht-line-strong);
}

.naradie-detail__placeholder {
  width: 32px;
  height: 32px;
}

.naradie-detail__thumb img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.naradie-detail__title-block {
  flex: 1 1 20rem;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: var(--ht-space-1);
}

.naradie-detail__title {
  margin: 0;
  font-size: var(--ht-text-5);
  font-weight: 600;
  overflow-wrap: anywhere;
}

.naradie-detail__meta {
  margin: 0;
  color: var(--ht-ink-muted);
}

/* D-87: how the tool stands on the web — in words, coloured as the design. */
.naradie-detail__web {
  font-weight: 500;
}

.naradie-detail__web--available {
  color: var(--ht-ok);
}

.naradie-detail__web--poolEmpty {
  color: var(--ht-warn-ink);
}

.naradie-detail__web--hidden {
  color: var(--ht-ink-muted);
}

.naradie-detail__head-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--ht-space-3);
}

.naradie-detail__web-link {
  display: inline-flex;
  align-items: center;
  min-height: var(--ht-hit-min);
  padding: 0 var(--ht-space-4);
  border: var(--ht-line-width) solid var(--ht-line);
  border-radius: var(--ht-radius-card);
  background: var(--ht-surface);
  color: var(--ht-ink);
  font-family: var(--ht-button-font);
  font-size: var(--ht-text-2);
  font-weight: var(--ht-button-weight);
  letter-spacing: var(--ht-button-tracking);
  text-transform: var(--ht-button-case);
  text-decoration: none;
}

.naradie-detail__unpublish {
  color: var(--ht-danger);
}

.naradie-detail__tabs {
  display: flex;
  gap: var(--ht-space-2);
  overflow-x: auto;
  scrollbar-width: none;
  /* Room for the focus ring inside the scrolling row. */
  padding: var(--ht-focus-ring-offset) var(--ht-focus-ring-width);
  margin: 0 calc(-1 * var(--ht-focus-ring-width));
}

.naradie-detail__tab {
  flex: none;
  white-space: nowrap;
  display: inline-flex;
  align-items: center;
  gap: var(--ht-space-2);
  min-height: var(--ht-hit-min);
  padding: 0 var(--ht-space-4);
  /* D-92 (owner review): each tab is a whole, bordered control. */
  border: var(--ht-line-width) solid var(--ht-line);
  border-radius: var(--ht-radius-card);
  background: var(--ht-surface);
  color: var(--ht-ink-muted);
  font: inherit;
  font-weight: 600;
  cursor: pointer;
  transition:
    background-color var(--ht-motion),
    border-color var(--ht-motion);
}

.naradie-detail__tab:hover {
  border-color: var(--ht-line-strong);
  color: var(--ht-ink);
}

.naradie-detail__tab[aria-selected='true'] {
  border-color: var(--ht-brand);
  background: var(--ht-brand-tint);
  color: var(--ht-brand);
}

.naradie-detail__tab:focus-visible {
  outline: var(--ht-focus-ring-width) solid var(--ht-signal-deep);
  outline-offset: var(--ht-focus-ring-offset);
}

.naradie-detail__save {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: flex-end;
  gap: var(--ht-space-3);
  margin-top: var(--ht-space-4);
}

.naradie-detail__saved {
  margin: 0;
  color: var(--ht-ok);
  font-weight: 600;
}

.naradie-detail__unsaved {
  margin: 0;
  color: var(--ht-ink-muted);
}

.naradie-detail__basics {
  display: grid;
  grid-template-columns: minmax(18rem, 2fr) minmax(0, 3fr);
  align-items: start;
  gap: var(--ht-space-4);
}

@media (max-width: 1000px) {
  .naradie-detail__basics {
    grid-template-columns: minmax(0, 1fr);
  }
}

.naradie-detail__web-cards {
  display: flex;
  flex-direction: column;
  gap: var(--ht-space-4);
}

.naradie-detail__card {
  display: flex;
  flex-direction: column;
  gap: var(--ht-space-3);
  padding: var(--ht-space-4) var(--ht-space-5);
  border: var(--ht-line-width) solid var(--ht-line);
  border-radius: var(--ht-radius-card);
  background: var(--ht-surface);
  min-width: 0;
}

.naradie-detail__card-head {
  display: flex;
  flex-direction: column;
  gap: var(--ht-space-1);
}

.naradie-detail__card-title {
  margin: 0;
  font-size: var(--ht-text-4);
}

.naradie-detail__card-hint {
  margin: 0;
  color: var(--ht-ink-muted);
  font-size: var(--ht-text-2);
}

.naradie-detail__field {
  display: flex;
  flex-direction: column;
  gap: var(--ht-space-1);
}

.naradie-detail__field-label {
  font-size: var(--ht-text-1);
  font-weight: 600;
  letter-spacing: var(--ht-tracking-wide);
  text-transform: uppercase;
  color: var(--ht-ink-muted);
}

.naradie-detail__field input {
  min-height: var(--ht-hit-min);
  padding: 0 var(--ht-space-3);
  border: var(--ht-line-width) solid var(--ht-line-strong);
  border-radius: var(--ht-radius-card);
  font: inherit;
}

.naradie-detail__field input[aria-invalid='true'] {
  border-color: var(--ht-danger);
}

.naradie-detail__field-hint {
  color: var(--ht-ink-muted);
  font-size: var(--ht-text-1);
}

.naradie-detail__field-hint--error {
  color: var(--ht-danger);
}

.naradie-detail__panel {
  display: flex;
  flex-direction: column;
}

@media print {
  /* Only the label sheet prints (C-33 hides its own screen part). */
  .naradie-detail__back,
  .naradie-detail__head,
  .naradie-detail__tabs,
  .naradie-detail__basics > .naradie-detail__card,
  .naradie-detail__web-cards {
    display: none !important;
  }

  .naradie-detail {
    max-width: none;
    margin: 0;
    padding: 0;
  }
}
</style>
