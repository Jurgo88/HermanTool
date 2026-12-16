<script setup lang="ts">
// Náradie detail (D-88, D-87, W9, FR-37, FR-25; S-19 + S-20; #353): one
// AssetType on its own page — its data in the S-19 editor (which keeps its
// own sections: basics with the price and deposit, classification, content,
// photographs) and its units (C-33). The header says how the tool stands on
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

type Tab = 'data' | 'units'
const tab = computed<Tab>(() => (route.query.tab === 'units' ? 'units' : 'data'))
// D-88 (#354): opened right after "+ Pridať náradie" registered its units.
const printOnOpen = route.query.print === '1'

function tabId(value: Tab) {
  return `naradie-detail-tab-${value}`
}

async function setTab(next: Tab, moveFocus = false) {
  await router.replace({
    query: { ...route.query, tab: next === 'data' ? undefined : next, print: undefined },
  })
  if (moveFocus) {
    await nextTick()
    document.getElementById(tabId(next))?.focus()
  }
}

function onTabKeydown(event: KeyboardEvent) {
  if (['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(event.key)) {
    event.preventDefault()
    const next: Tab =
      event.key === 'Home' ? 'data' : event.key === 'End' ? 'units' : tab.value === 'data' ? 'units' : 'data'
    void setTab(next, true)
  }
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
        sk.adminNaradie.backToList
      }}</NuxtLink>
      <AppAlert :code="errorCode" />

      <template v-if="assetType">
        <header class="naradie-detail__head">
          <span class="naradie-detail__thumb" aria-hidden="true">
            <img v-if="assetType.imageUrl" :src="assetType.imageUrl" alt="" width="144" height="144" />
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
              <span v-if="assetType.principalIds.length > 0">
                · {{ sk.adminCatalog.accessoryBadge }}
              </span>
            </p>
            <p class="naradie-detail__web">
              <StateChip
                v-if="webState === 'hidden'"
                tone="neutral"
                :label="sk.adminCatalog.unpublished"
              />
              <DerivedBadge v-else-if="webState === 'poolEmpty'" tone="noshow">
                {{ sk.adminNaradie.webPoolEmpty }}
              </DerivedBadge>
              <span v-else class="naradie-detail__web-ok">{{ sk.adminNaradie.webAvailable }}</span>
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
              {{ sk.adminCatalog.unpublishAction }}
            </AppButton>
          </div>
        </header>

        <div class="naradie-detail__tabs" role="tablist" :aria-label="sk.adminNaradie.tabsLabel">
          <button
            v-for="section in ['data', 'units'] as const"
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
            {{
              section === 'data'
                ? sk.adminNaradie.tabs.data
                : sk.adminNaradie.tabs.units.replace('{count}', String(unitCount ?? '…'))
            }}
          </button>
        </div>

        <section
          v-show="tab === 'data'"
          :id="`${tabId('data')}-panel`"
          class="naradie-detail__panel"
          role="tabpanel"
          :aria-labelledby="tabId('data')"
        >
          <AssetTypeEditor
            :key="editorKey"
            :asset-type="assetType"
            :power-sources="powerSources"
            :use-areas="useAreas"
            :principal-candidates="principalCandidates"
            @save="save"
            @dirty-change="editorDirty = $event"
            @images-change="onImagesChange"
          />
          <div class="naradie-detail__save">
            <p v-if="saved && !editorDirty" class="naradie-detail__saved" role="status">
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
  max-width: 1100px;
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
  overflow-wrap: anywhere;
}

.naradie-detail__meta,
.naradie-detail__web {
  margin: 0;
  color: var(--ht-ink-muted);
}

.naradie-detail__web-ok {
  color: var(--ht-ok);
  font-weight: 600;
}

.naradie-detail__head-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--ht-space-3);
}

.naradie-detail__web-link {
  font-weight: 600;
}

.naradie-detail__unpublish {
  color: var(--ht-danger);
}

.naradie-detail__tabs {
  display: flex;
  flex-wrap: wrap;
  gap: var(--ht-space-1);
  border-bottom: var(--ht-line-width) solid var(--ht-line);
}

.naradie-detail__tab {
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
  color: var(--ht-ink);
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
