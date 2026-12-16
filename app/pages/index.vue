<script setup lang="ts">
// S-01 catalog browse (FR-01, FR-02, D-54, D-57, D-58, W1; issue #156).
// No login, no cookie, no tracking — a Visitor is deliberately not a
// tracked identity (P2 §7). Browsed without dates: availability lives on
// the S-02 detail (D-58), which also closes UIF-04's per-card fan-out.
// The public list never contains an Accessory (D-57); the server already
// leaves them out.
import { sk } from '~/i18n/sk'
import { matchesSelection, type ClassificationSelection } from '~/utils/catalog-filter'
import type { MonetaryAmountView } from '~/utils/format'

definePageMeta({ layout: 'public' })

// D-73: online payment is switched off for the pilot.
const onlinePaymentEnabled = useRuntimeConfig().public.onlinePaymentEnabled === true

interface AssetTypeView {
  id: number
  name: string
  dayRate: MonetaryAmountView
  powerSourceId: number | null
  useAreaIds: number[]
  imageUrl: string | null
  handlingNotice: string
  // D-87: listed last by the server, with a "currently unavailable" badge.
  poolEmpty: boolean
}

interface ClassificationView {
  powerSources: { id: number; label: string }[]
  useAreas: { id: number; label: string }[]
}

const {
  data: assetTypes,
  status: assetTypesStatus,
  refresh,
} = await useFetch<AssetTypeView[]>('/api/public/asset-types')
// D-59 (#301, #302, #303): hours, contact and map, below the catalog.
const { data: shopInfo } = await useShopInfo()
const { data: classification } = await useFetch<ClassificationView>(
  '/api/public/catalog-classification',
)
// D-64 (#214): the AI recommendation shows only when the server says so —
// configured and under this month's cap. Otherwise only the filters.
const { data: recommendationStatus } = await useFetch<{ available: boolean }>(
  '/api/public/tool-recommendation/status',
)

const selection = ref<ClassificationSelection>({ powerSourceIds: [], useAreaIds: [] })

const visible = computed(() =>
  (assetTypes.value ?? []).filter((assetType) => matchesSelection(assetType, selection.value)),
)

function clearSelection() {
  selection.value = { powerSourceIds: [], useAreaIds: [] }
}
</script>

<template>
  <main class="catalog-page">
    <div class="catalog">
    <header class="catalog__intro">
      <h1 class="catalog__title">{{ sk.publicCatalog.title }}</h1>
      <p class="catalog__lead">
        {{ onlinePaymentEnabled ? sk.publicCatalog.lead : sk.publicCatalog.leadOnSiteOnly }}
      </p>
    </header>

    <ToolRecommendation v-if="recommendationStatus?.available" />

    <div v-if="classification" class="catalog__filters">
      <ClassificationFilter
        v-model="selection"
        :power-sources="classification.powerSources"
        :use-areas="classification.useAreas"
      />
    </div>

    <p v-if="assetTypesStatus === 'pending'" aria-busy="true">{{ sk.publicCatalog.loading }}</p>
    <AppAlert v-else-if="assetTypesStatus === 'error'" :message="sk.publicCatalog.loadError" />
    <EmptyState
      v-else-if="assetTypes && assetTypes.length === 0"
      :message="sk.publicCatalog.empty"
    />
    <EmptyState v-else-if="visible.length === 0" :message="sk.publicCatalog.noMatch">
      <AppButton variant="secondary" @click="clearSelection">{{
        sk.publicCatalog.clearFilters
      }}</AppButton>
    </EmptyState>

    <ul v-else class="catalog__grid">
      <li v-for="assetType in visible" :key="assetType.id">
        <AssetTypeCard
          :asset-type-id="assetType.id"
          :name="assetType.name"
          :day-rate="assetType.dayRate"
          :image-url="assetType.imageUrl"
          :handling-notice="assetType.handlingNotice"
          :pool-empty="assetType.poolEmpty"
        />
      </li>
    </ul>

    <AppButton v-if="assetTypesStatus === 'error'" variant="secondary" @click="refresh()">
      {{ sk.publicCatalog.retryAction }}
    </AppButton>

    <ShopInfo v-if="shopInfo" :info="shopInfo" />
    </div>
  </main>
</template>

<style scoped>
.catalog-page {
  width: 100%;
}

.catalog {
  width: 100%;
  box-sizing: border-box;
  max-width: 1200px;
  margin: 0 auto;
  padding: var(--ht-space-5) var(--ht-space-4) var(--ht-space-6);
  display: flex;
  flex-direction: column;
  gap: var(--ht-space-5);
}

.catalog__intro {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--ht-space-2);
  text-align: center;
}

.catalog__title {
  margin: 0;
}

.catalog__lead {
  margin: 0;
  max-width: 56ch;
  color: var(--ht-ink-muted);
  font-size: var(--ht-text-3);
}

.catalog__filters {
  padding: var(--ht-space-4);
  border-radius: var(--ht-radius-plate);
  background: var(--ht-surface);
  box-shadow: var(--ht-shadow-card);
}

.catalog__grid > li {
  display: flex;
}

.catalog__grid {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  /* Every row as tall as the tallest, so all cards share one size. */
  grid-auto-rows: 1fr;
  gap: var(--ht-space-3);
}

@media (min-width: 720px) {
  .catalog__grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: var(--ht-space-4);
  }
}

@media (min-width: 1024px) {
  .catalog__grid {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
}
</style>
