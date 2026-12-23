<!-- C-32 (S-01…S-07, D-59; #301, #303). The public footer on the brand's
  deep blue: who rents the tools and how to reach them, the opening hours
  (also the pickup and return hours), the legal pages, and — set apart —
  the staff sign-in (D-14: not where a Customer looks for their own).
  Everything about the shop comes from the Tenant's settings through
  useShopInfo; a detail not set yet is simply left out. Kept compact: on a
  phone contact and hours sit side by side and the links share one row. -->
<script setup lang="ts">
import { sk } from '~/i18n/sk'
import type { ShopInfoView } from '~/composables/useShopInfo'
import { formatOpeningHours } from '~/utils/format'

const props = defineProps<{ info: ShopInfoView | null | undefined }>()
const { openSettings } = useConsent()

const hours = computed(() =>
  props.info?.openingHours
    ? formatOpeningHours(props.info.openingHours, sk.shopInfo.weekdayShort)
    : [],
)
const hasContact = computed(() => !!(props.info?.phone || props.info?.email || props.info?.address))
</script>

<template>
  <footer class="public-footer">
    <div class="public-footer__inner">
      <div class="public-footer__brand">
        <NuxtLink to="/" class="public-footer__logo-link" :aria-label="sk.publicHeader.homeLabel">
          <img
            class="public-footer__logo"
            src="/brand/rent-star-logo.svg"
            alt=""
            width="204"
            height="100"
          />
        </NuxtLink>
        <p class="public-footer__tagline">{{ sk.publicFooter.tagline }}</p>
        <NuxtLink to="/" class="public-footer__cta">{{ sk.publicFooter.catalogAction }}</NuxtLink>
      </div>

      <section
        v-if="hasContact"
        class="public-footer__block"
        aria-labelledby="public-footer-contact"
      >
        <h2 id="public-footer-contact">{{ sk.shopInfo.contactHeading }}</h2>
        <ul class="public-footer__list">
          <li v-if="info?.phone && info.phoneHref">
            <a :href="info.phoneHref">{{ info.phone }}</a>
          </li>
          <li v-if="info?.email">
            <a :href="`mailto:${info.email}`">{{ info.email }}</a>
          </li>
        </ul>
        <address v-if="info?.address" class="public-footer__address">{{ info.address }}</address>
        <a
          v-if="info?.mapLink"
          :href="info.mapLink"
          class="public-footer__map"
          target="_blank"
          rel="noopener"
          >{{ sk.publicFooter.mapAction }}</a
        >
      </section>

      <section
        v-if="hours.length > 0"
        class="public-footer__block"
        aria-labelledby="public-footer-hours"
      >
        <h2 id="public-footer-hours">{{ sk.shopInfo.hoursHeading }}</h2>
        <dl class="public-footer__hours">
          <template v-for="row in hours" :key="row.days">
            <dt>{{ row.days }}</dt>
            <dd :class="{ 'public-footer__closed': row.hours === null }">
              {{ row.hours ?? sk.shopInfo.closed }}
            </dd>
          </template>
        </dl>
        <p class="public-footer__note">{{ sk.publicFooter.hoursNote }}</p>
      </section>

      <nav class="public-footer__block public-footer__info" aria-labelledby="public-footer-info">
        <h2 id="public-footer-info">{{ sk.publicFooter.infoHeading }}</h2>
        <ul class="public-footer__list public-footer__links">
          <li class="public-footer__catalog-link">
            <NuxtLink to="/">{{ sk.publicFooter.catalogLink }}</NuxtLink>
          </li>
          <li>
            <NuxtLink to="/podmienky">{{ sk.publicFooter.termsLink }}</NuxtLink>
          </li>
          <li>
            <NuxtLink to="/sukromie">{{ sk.publicFooter.privacyLink }}</NuxtLink>
          </li>
          <li>
            <!-- D-98: the cookie choice can be changed or withdrawn any time. -->
            <button type="button" class="public-footer__cookie-settings" @click="openSettings">
              {{ sk.publicFooter.cookieSettings }}
            </button>
          </li>
        </ul>
      </nav>
    </div>

    <div class="public-footer__bar">
      <div class="public-footer__bar-inner">
        <span>{{
          sk.publicFooter.operatorLine.replace('{company}', sk.publicFooter.company)
        }}</span>
        <!-- The way in for Rent Star's own people (D-14), set apart from the
          pages a Customer reads. -->
        <NuxtLink to="/login" class="public-footer__staff">{{
          sk.publicFooter.staffLogin
        }}</NuxtLink>
      </div>
    </div>
  </footer>
</template>

<style scoped>
.public-footer {
  margin-top: auto;
  background: var(--ht-brand-deep);
  color: var(--ht-on-brand);
  font-size: var(--ht-text-2);
}

.public-footer a {
  color: inherit;
}

.public-footer__inner {
  max-width: 1200px;
  margin: 0 auto;
  padding: var(--ht-space-6) max(var(--ht-space-5), var(--ht-safe-right)) var(--ht-space-5)
    max(var(--ht-space-5), var(--ht-safe-left));
  display: grid;
  grid-template-columns: 1.3fr 1fr 1fr 1fr;
  gap: var(--ht-space-5) var(--ht-space-6);
}

.public-footer__logo {
  display: block;
  width: calc(var(--ht-space-7) * 2.5);
  height: auto;
}

.public-footer__logo-link {
  display: inline-block;
}

.public-footer__tagline {
  margin: var(--ht-space-2) 0 var(--ht-space-3);
  max-width: 30ch;
  line-height: 1.45;
}

.public-footer__cta {
  display: inline-flex;
  align-items: center;
  min-height: var(--ht-hit-min);
  padding: 0 var(--ht-space-4);
  border-radius: var(--ht-radius-tile);
  background: var(--ht-surface);
  color: var(--ht-brand-deep) !important;
  font-family: var(--ht-font-condensed);
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  text-decoration: none;
}

.public-footer h2 {
  margin: 0 0 var(--ht-space-2);
  font-family: var(--ht-font-condensed);
  font-size: var(--ht-text-1);
  font-weight: 600;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: var(--ht-brand-light);
}

.public-footer__list {
  margin: 0;
  padding: 0;
  list-style: none;
}

.public-footer__list a,
.public-footer__map,
.public-footer__cookie-settings {
  display: inline-flex;
  align-items: center;
  min-height: var(--ht-hit-min);
  text-decoration: none;
}

.public-footer__list a:hover,
.public-footer__map:hover,
.public-footer__cookie-settings:hover,
.public-footer__staff:hover {
  text-decoration: underline;
  text-underline-offset: 3px;
}

.public-footer__address {
  font-style: normal;
  line-height: 1.45;
  white-space: pre-line;
}

.public-footer__map {
  text-decoration: underline;
  text-underline-offset: 3px;
}

.public-footer__hours {
  display: grid;
  grid-template-columns: auto 1fr;
  gap: var(--ht-space-1) var(--ht-space-3);
  margin: 0;
}

.public-footer__hours dd {
  margin: 0;
  font-variant-numeric: tabular-nums;
}

.public-footer__closed {
  color: var(--ht-brand-light);
}

.public-footer__note {
  margin: var(--ht-space-2) 0 0;
  font-size: var(--ht-text-1);
  color: var(--ht-brand-light);
}

.public-footer__bar {
  border-top: 1px solid var(--ht-brand);
}

.public-footer__bar-inner {
  max-width: 1200px;
  margin: 0 auto;
  padding: var(--ht-space-1) max(var(--ht-space-5), var(--ht-safe-right))
    calc(var(--ht-space-1) + var(--ht-safe-bottom)) max(var(--ht-space-5), var(--ht-safe-left));
  display: flex;
  flex-wrap: wrap;
  gap: 0 var(--ht-space-5);
  align-items: center;
  justify-content: space-between;
  font-size: var(--ht-text-1);
}

.public-footer__staff {
  display: inline-flex;
  align-items: center;
  min-height: var(--ht-hit-min);
  text-decoration: underline;
  text-underline-offset: 3px;
}

.public-footer a:focus-visible {
  outline: 3px solid var(--ht-on-brand);
  outline-offset: 2px;
}

@media print {
  .public-footer {
    background: none;
    color: var(--ht-ink);
  }
}

/* Tablet: the brand on its own row, the three blocks beneath. */
@media (max-width: 899px) {
  .public-footer__inner {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }

  .public-footer__brand {
    grid-column: 1 / -1;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--ht-space-2) var(--ht-space-4);
  }

  .public-footer__tagline {
    flex: 1 1 calc(var(--ht-space-7) * 5);
    margin: 0;
  }
}

/* Phone: compact — a small logo beside the line, contact and hours side by
 * side, the links in one row; the catalog button is the page itself. */
@media (max-width: 599px) {
  .public-footer__inner {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: var(--ht-space-4) var(--ht-space-4);
    padding-top: var(--ht-space-5);
    padding-bottom: var(--ht-space-3);
  }

  .public-footer__logo {
    width: calc(var(--ht-space-7) * 1.75);
  }

  .public-footer__tagline {
    flex-basis: 0;
    font-size: var(--ht-text-1);
  }

  /* The logo and the page itself already lead to the catalog. */
  .public-footer__cta,
  .public-footer__note,
  .public-footer__catalog-link {
    display: none;
  }

  .public-footer__info {
    grid-column: 1 / -1;
  }

  .public-footer__info h2 {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }

  .public-footer__links {
    display: flex;
    flex-wrap: wrap;
    gap: 0 var(--ht-space-4);
  }
}
.public-footer__cookie-settings {
  padding: 0;
  border: 0;
  background: none;
  color: inherit;
  font: inherit;
  cursor: pointer;
}
</style>
