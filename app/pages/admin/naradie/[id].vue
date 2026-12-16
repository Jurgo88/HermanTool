<script setup lang="ts">
// Náradie detail (D-88, D-91, D-87, W9, FR-37, FR-25; S-19 + S-20; #353):
// one AssetType on its own page, as the design of 16 December — tabs
// Základné (name, description, classification, content), Cena a záloha,
// Fotky (one S-19 editor shown a part at a time, so a save keeps every
// tab's edits) and Kusy (C-33). The header says how the tool stands on
// the public web, derived from its units (D-87). Publishing and hiding stay
// here, hiding behind ConfirmAction (C-19). Every request goes through the
// same Nitro routes as before (requireOperator); a 401 asks for the password
// over the page (#313).
import { sk } from '~/i18n/sk'
import { formatMoney } from '~/utils/format'
import { getErrorCode } from '~/utils/error-code'
import type { EditableAssetType } from '~/components/AssetTypeEditor.vue'
import type { CatalogImageView } from '~/components/CatalogImageGallery.vue'

definePageMeta({ layout: 'admin' })

interface AssetTypeView extends EditableAssetType {
  published: boolean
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

// --- Tabs, kept in the address ---

const TABS = ['basics', 'price', 'photos', 'related', 'units'] as const
type Tab = (typeof TABS)[number]
const tab = computed<Tab>(() =>
  TABS.includes(route.query.tab as Tab) ? (route.query.tab as Tab) : 'basics',
)
const editorPart = computed(() => (tab.value === 'units' ? 'basics' : tab.value))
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
  const index = TABS.indexOf(tab.value)
  const next =
    event.key === 'ArrowRight'
      ? TABS[(index + 1) % TABS.length]
      : event.key === 'ArrowLeft'
        ? TABS[(index - 1 + TABS.length) % TABS.length]
        : event.key === 'Home'
          ? TABS[0]
          : event.key === 'End'
            ? TABS[TABS.length - 1]
            : undefined
  if (next) {
    event.preventDefault()
    void setTab(next, true)
  }
}

function tabLabel(value: Tab): string {
  return value === 'units'
    ? sk.adminNaradie.tabs.units.replace('{count}', String(unitCount.value ?? '…'))
    : sk.adminNaradie.tabs[value]
}

// --- Saving the editor ---

const saving = ref(false)
const saved = ref(false)
const editorDirty = ref(false)
const editorKey = ref(0)

async function save(body: Record<string, unknown>) {
  errorCode.value = null
  saved.value = false
  saving.value = true
  try {
    await $fetch(`/api/catalog/asset-types/${assetTypeId}`, { method: 'PATCH', body })
    await load()
    editorKey.value += 1
    saved.value = true
  } catch (err: unknown) {
    await onError(err)
  } finally {
    saving.value = false
  }
}

watch(editorDirty, (dirty) => {
  if (dirty) saved.value = false
})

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
            :aria-controls="
              section === 'units' ? `${tabId('units')}-panel` : 'naradie-detail-editor'
            "
            :aria-selected="tab === section"
            :tabindex="tab === section ? 0 : -1"
            @click="setTab(section)"
            @keydown="onTabKeydown"
          >
            {{ tabLabel(section) }}
          </button>
        </div>

        <!-- One editor for the three data tabs: a save keeps every tab's edits. -->
        <section
          v-show="tab !== 'units'"
          id="naradie-detail-editor"
          class="naradie-detail__panel"
          role="tabpanel"
          :aria-labelledby="tabId(tab === 'units' ? 'basics' : tab)"
        >
          <AssetTypeEditor
            :key="editorKey"
            :asset-type="assetType"
            :power-sources="powerSources"
            :use-areas="useAreas"
            :principal-candidates="principalCandidates"
            :part="editorPart"
            @save="save"
            @dirty-change="editorDirty = $event"
            @images-change="onImagesChange"
            @invalid-part="setTab($event)"
          />
          <div v-if="tab !== 'photos'" class="naradie-detail__save">
            <p v-if="editorDirty" class="naradie-detail__unsaved">
              {{ sk.adminNaradie.unsaved }}
            </p>
            <p v-else-if="saved" class="naradie-detail__saved" role="status">
              {{ sk.adminCatalog.saved }}
            </p>
            <AppButton
              type="submit"
              form="asset-type-editor-form"
              variant="primary"
              :pending="saving"
              :disabled="!editorDirty"
            >
              {{ saving ? sk.adminCatalog.saving : sk.adminCatalog.saveAction }}
            </AppButton>
          </div>
        </section>
      </template>
    </div>

    <section
      v-if="assetType"
      v-show="tab === 'units'"
      :id="`${tabId('units')}-panel`"
      class="naradie-detail__panel"
      role="tabpanel"
      :aria-labelledby="tabId('units')"
    >
      <AssetTypeUnits
        :asset-type-id="assetType.id"
        :asset-type-name="assetType.name"
        :print-on-open="printOnOpen"
        @change="onUnitsChange"
      />
    </section>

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
  overflow-x: auto;
  scrollbar-width: none;
  gap: var(--ht-space-1);
  border-bottom: var(--ht-line-width) solid var(--ht-line);
}

.naradie-detail__tab {
  flex: none;
  white-space: nowrap;
  min-height: 44px;
  padding: 0 var(--ht-space-4);
  border: 0;
  border-bottom: 3px solid transparent;
  margin-bottom: calc(-1 * var(--ht-line-width));
  background: none;
  color: var(--ht-ink-muted);
  font: inherit;
  font-weight: 600;
  cursor: pointer;
}

.naradie-detail__tab[aria-selected='true'] {
  color: var(--ht-brand);
  border-bottom-color: var(--ht-brand);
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

.naradie-detail__panel {
  display: flex;
  flex-direction: column;
}

@media print {
  .naradie-detail__screen {
    display: none;
  }

  .naradie-detail {
    max-width: none;
    margin: 0;
    padding: 0;
  }
}
</style>
