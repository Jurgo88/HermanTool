<script setup lang="ts">
// S-01 (D-59, D-42; #301, #302, #303): where to find the shop, when it is
// open — which is also when tools are picked up and returned — and how to
// reach it. D-97 (#383), D-98 (#385): the map is Google Maps in an iframe,
// loaded only with consent for „Mapy“ — from the cookie choice, or by
// pressing „Zobraziť mapu“, which records it; the link is always there.
// Nothing is computed here: the hours come as "HH:MM" and are laid out by
// the formatting module.
import { sk } from '~/i18n/sk'
import { formatOpeningHours } from '~/utils/format'
import type { ShopInfoView } from '~/composables/useShopInfo'

const props = defineProps<{ info: ShopInfoView }>()

const rows = computed(() =>
  props.info.openingHours
    ? formatOpeningHours(props.info.openingHours, sk.shopInfo.weekdayShort)
    : [],
)
const { allows, grant } = useConsent()
const mapShown = computed(() => allows('maps'))
</script>

<template>
  <section class="shop-info" aria-labelledby="shop-info-heading">
    <h2 id="shop-info-heading" class="shop-info__heading">{{ sk.shopInfo.heading }}</h2>
    <div class="shop-info__body">
      <div class="shop-info__facts">
        <div v-if="rows.length > 0" class="shop-info__block">
          <h3>{{ sk.shopInfo.hoursHeading }}</h3>
          <dl class="shop-info__hours">
            <template v-for="row in rows" :key="row.days">
              <dt>{{ row.days }}</dt>
              <dd :class="{ 'shop-info__closed': row.hours === null }">
                {{ row.hours ?? sk.shopInfo.closed }}
              </dd>
            </template>
          </dl>
          <p class="shop-info__note">{{ sk.shopInfo.hoursNote }}</p>
        </div>

        <div class="shop-info__block">
          <h3>{{ sk.shopInfo.contactHeading }}</h3>
          <dl class="shop-info__contact">
            <template v-if="info.address">
              <dt>{{ sk.shopInfo.addressLabel }}</dt>
              <dd>{{ info.address }}</dd>
            </template>
            <template v-if="info.phone && info.phoneHref">
              <dt>{{ sk.shopInfo.phoneLabel }}</dt>
              <dd>
                <a :href="info.phoneHref">{{ info.phone }}</a>
              </dd>
            </template>
            <template v-if="info.email">
              <dt>{{ sk.shopInfo.emailLabel }}</dt>
              <dd>
                <a :href="`mailto:${info.email}`">{{ info.email }}</a>
              </dd>
            </template>
          </dl>
        </div>
      </div>

      <div v-if="info.mapEmbedUrl || info.mapLink" class="shop-info__map">
        <iframe
          v-if="mapShown && info.mapEmbedUrl"
          :src="info.mapEmbedUrl"
          :title="sk.shopInfo.mapTitle.replace('{address}', info.address ?? '')"
          class="shop-info__map-frame"
          loading="lazy"
          referrerpolicy="no-referrer-when-downgrade"
        ></iframe>
        <div v-else-if="info.mapEmbedUrl" class="shop-info__map-placeholder">
          <AppButton type="button" variant="secondary" @click="grant('maps')">
            {{ sk.shopInfo.mapShowAction }}
          </AppButton>
          <p class="shop-info__note">{{ sk.shopInfo.mapConsentNote }}</p>
        </div>
        <a
          v-if="info.mapLink"
          :href="info.mapLink"
          target="_blank"
          rel="noopener noreferrer"
          class="shop-info__map-link"
        >
          {{ sk.shopInfo.mapLink }}
        </a>
      </div>
    </div>
  </section>
</template>

<style scoped>
.shop-info {
  display: flex;
  flex-direction: column;
  gap: var(--ht-space-4);
  padding: var(--ht-space-5) var(--ht-space-4);
  border-radius: var(--ht-radius-plate);
  background: var(--ht-surface);
  box-shadow: var(--ht-shadow-card);
}

.shop-info__heading {
  margin: 0;
}

.shop-info__body {
  display: grid;
  gap: var(--ht-space-5);
}

.shop-info__facts {
  display: grid;
  gap: var(--ht-space-5);
  align-content: start;
}

.shop-info__block {
  display: flex;
  flex-direction: column;
  gap: var(--ht-space-2);
}

.shop-info__block h3 {
  margin: 0;
  font-size: var(--ht-text-3);
}

.shop-info__hours,
.shop-info__contact {
  display: grid;
  grid-template-columns: max-content 1fr;
  gap: var(--ht-space-1) var(--ht-space-4);
  margin: 0;
}

.shop-info__hours dt,
.shop-info__contact dt {
  font-weight: 600;
}

.shop-info__hours dd,
.shop-info__contact dd {
  margin: 0;
}

.shop-info__contact a {
  display: inline-flex;
  align-items: center;
  min-height: var(--ht-hit-min);
}

.shop-info__closed,
.shop-info__note {
  color: var(--ht-ink-muted);
}

.shop-info__note {
  margin: 0;
}

.shop-info__map {
  display: flex;
  flex-direction: column;
  gap: var(--ht-space-2);
}

.shop-info__map-frame,
.shop-info__map-placeholder {
  display: block;
  width: 100%;
  aspect-ratio: 16 / 9;
  border-radius: var(--ht-radius-card);
  border: var(--ht-line-width) solid var(--ht-line);
}

.shop-info__map-placeholder {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: var(--ht-space-2);
  padding: var(--ht-space-4);
  text-align: center;
  background: var(--ht-surface-sunk);
}

.shop-info__map-link {
  display: inline-flex;
  align-items: center;
  min-height: var(--ht-hit-min);
  align-self: flex-start;
}

@media (min-width: 720px) {
  .shop-info {
    padding: var(--ht-space-5);
  }

  .shop-info__body {
    grid-template-columns: minmax(0, 1fr) minmax(0, 1.2fr);
  }

  .shop-info__facts {
    grid-template-columns: 1fr;
  }
}
</style>
