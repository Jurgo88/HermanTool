<!-- C-23 (D-56, D-58; design foundation §5, S-01). One catalog grid cell:
  image (or a neutral placeholder, never a broken image), name and day
  rate. The whole card links to the S-02 detail. -->
<script setup lang="ts">
import { sk } from '~/i18n/sk'
import type { MonetaryAmountView } from '~/utils/format'

defineProps<{
  assetTypeId: number
  name: string
  dayRate: MonetaryAmountView
  imageUrl: string | null
  // D-55 (#304): the operating caution („Dvojtakt — benzín s olejom"),
  // empty = none. A strip on the image, so every card keeps its height;
  // the full text is on S-02.
  handlingNotice?: string
  // D-87: no unit to rent at all — a derived fact, never "taken".
  poolEmpty?: boolean
}>()
</script>

<template>
  <NuxtLink :to="`/naradie/${assetTypeId}`" class="asset-type-card">
    <div class="asset-type-card__image">
      <img
        v-if="imageUrl"
        :src="imageUrl"
        alt=""
        loading="lazy"
        width="400"
        height="400"
      />
      <span v-else class="asset-type-card__placeholder">{{
        sk.publicCatalog.imagePlaceholder
      }}</span>
      <span v-if="handlingNotice" class="asset-type-card__notice" :title="handlingNotice">
        {{ handlingNotice }}
      </span>
    </div>
    <span class="asset-type-card__name" :title="name">{{ name }}</span>
    <span class="asset-type-card__rate">
      <MoneyAmount :amount="dayRate" /> {{ sk.publicCatalog.perDaySuffix }}
    </span>
    <DerivedBadge v-if="poolEmpty" tone="muted" class="asset-type-card__unavailable">
      {{ sk.publicCatalog.poolEmptyBadge }}
    </DerivedBadge>
  </NuxtLink>
</template>

<style scoped>
.asset-type-card {
  /* Fills its flex parent on both axes. Without flex/min-width the card shrinks
   * to its text (the image is absolutely positioned, so it adds no width), and
   * cards with shorter names came out narrower and, via aspect-ratio, shorter. */
  flex: 1 1 auto;
  min-width: 0;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  gap: var(--ht-space-2);
  padding: var(--ht-space-3);
  background: var(--ht-surface);
  border: 1px solid transparent;
  border-radius: var(--ht-radius-tile);
  box-shadow: var(--ht-shadow-card);
  color: var(--ht-ink);
  text-decoration: none;
  transition:
    transform var(--ht-motion) ease-out,
    border-color var(--ht-motion) ease-out;
}

@media (hover: hover) {
  .asset-type-card:hover {
    transform: translateY(calc(var(--ht-space-1) * -1));
    border-color: var(--ht-brand-tint);
  }
}

.asset-type-card:focus-visible {
  outline: 3px solid var(--ht-signal-deep);
  outline-offset: 2px;
}

.asset-type-card__image {
  position: relative;
  aspect-ratio: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: var(--ht-space-2);
  border-radius: var(--ht-radius-tile);
  background: var(--ht-surface);
}

/* Safari: a percentage height inside an aspect-ratio box is indefinite, so the
 * image falls back to its intrinsic size and stretches. Pin it absolutely. */
.asset-type-card__image img {
  position: absolute;
  inset: 0;
  box-sizing: border-box;
  padding: var(--ht-space-2);
  width: 100%;
  height: 100%;
  object-fit: contain;
}

.asset-type-card__unavailable {
  align-self: flex-start;
}

.asset-type-card__notice {
  position: absolute;
  inset: auto 0 0;
  padding: var(--ht-space-1) var(--ht-space-2);
  border-radius: 0 0 var(--ht-radius-tile) var(--ht-radius-tile);
  background: var(--ht-danger);
  color: var(--ht-on-danger);
  font-size: var(--ht-text-1);
  font-weight: 600;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.asset-type-card__placeholder {
  color: var(--ht-ink-muted);
  font-size: var(--ht-text-2);
  text-align: center;
}

.asset-type-card__name {
  /* Takes the spare height, so the price always sits on the bottom edge.
   * Always two lines tall: shorter names reserve the space, longer ones are
   * clamped, so every card has the same height. The full name is on S-02. */
  flex: 1 1 auto;
  min-height: calc(2em * 1.3);
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  line-clamp: 2;
  overflow: hidden;
  overflow-wrap: anywhere;
  font-weight: 600;
  font-size: var(--ht-text-3);
  line-height: 1.3;
}

.asset-type-card__rate {
  align-self: flex-start;
  padding: var(--ht-space-1) var(--ht-space-3);
  border-radius: var(--ht-radius-tile);
  background: var(--ht-brand-tint);
  color: var(--ht-brand-deep);
  font-size: var(--ht-text-2);
  font-weight: 600;
}

@media (prefers-reduced-motion: reduce) {
  .asset-type-card {
    transition: none;
  }
}
</style>
