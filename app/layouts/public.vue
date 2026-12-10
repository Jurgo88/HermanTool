<!-- D-43, D-59; docs/design/interface-design-foundation.md §2, §4.3, §6.
  The Visitor/Customer surface: light, calm, honest about money, under
  the Tenant's own identity, Rent Star. The header is shared by S-01…S-07:
  wordmark home, the terms (S-07, also in the footer) and the Reservation
  draft. Only this header carries a gradient (D-59). theme-color (WP-6.1,
  §9) stays this surface's light --ht-paper. -->
<script setup lang="ts">
import { sk } from '~/i18n/sk'

// The Visitor's installable application (NFR-12), light chrome.
usePwaHead('public')

const { lines } = useReservationDraft()
const { data: shopInfo } = await useShopInfo()

// A page that opens with <PublicHero> joins the header to it (no curve).
const route = useRoute()
const joined = computed(() => route.meta.hero === true)
const draftUnits = computed(() => lines.value.reduce((sum, line) => sum + line.quantity, 0))
</script>

<template>
  <div class="public-surface" data-surface="public">
    <header class="public-header" :class="{ 'public-header--joined': joined }">
      <div class="public-header__inner">
        <NuxtLink to="/" class="public-header__brand" :aria-label="sk.publicHeader.homeLabel">
          <!-- The Tenant's own logo (D-59), white on the header gradient. The link
            carries the accessible name, so the image itself is decorative. -->
          <img
            class="public-header__logo"
            src="/brand/rent-star-logo.svg"
            alt=""
            width="204"
            height="100"
          />
          <span class="public-header__tagline">{{ sk.publicHeader.tagline }}</span>
        </NuxtLink>
        <nav class="public-header__nav" :aria-label="sk.publicHeader.navLabel">
          <NuxtLink to="/podmienky" class="public-header__terms">{{
            sk.publicHeader.termsLink
          }}</NuxtLink>
          <NuxtLink v-if="draftUnits > 0" to="/checkout" class="public-header__draft">
            {{ sk.publicHeader.draftLink.replace('{count}', String(draftUnits)) }}
          </NuxtLink>
        </nav>
      </div>
    </header>
    <slot />
    <footer class="public-surface__footer">
      <!-- D-59 (#301): who rents the tools and how to reach them, on every
        public page. -->
      <div class="public-surface__identity">
        <span>{{ sk.publicFooter.company }}</span>
        <a v-if="shopInfo?.phone && shopInfo.phoneHref" :href="shopInfo.phoneHref">
          {{ sk.publicFooter.phoneLabel }} {{ shopInfo.phone }}
        </a>
        <a v-if="shopInfo?.email" :href="`mailto:${shopInfo.email}`">
          {{ sk.publicFooter.emailLabel }} {{ shopInfo.email }}
        </a>
      </div>
      <NuxtLink to="/podmienky">{{ sk.publicFooter.termsLink }}</NuxtLink>
      <NuxtLink to="/sukromie">{{ sk.publicFooter.privacyLink }}</NuxtLink>
      <!-- The way in for Rent Star's own people. Customers have no account
        (D-14), so it is not in the header where a Customer would look for one. -->
      <NuxtLink to="/login" class="public-surface__staff-link">{{
        sk.publicFooter.staffLogin
      }}</NuxtLink>
    </footer>
  </div>
</template>

<style scoped>
.public-surface {
  min-height: 100vh;
  min-height: 100dvh;
  display: flex;
  flex-direction: column;
}

.public-header {
  background: var(--ht-header-gradient);
  border-radius: var(--ht-header-curve);
  color: var(--ht-on-brand);
}

.public-header--joined {
  background: var(--ht-band-gradient);
  border-radius: 0;
}

.public-header--joined .public-header__inner {
  padding-bottom: var(--ht-space-3);
}

.public-header__inner {
  max-width: 1200px;
  margin: 0 auto;
  padding: calc(var(--ht-space-5) + var(--ht-safe-top)) max(var(--ht-space-4), var(--ht-safe-right))
    var(--ht-space-6) max(var(--ht-space-4), var(--ht-safe-left));
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--ht-space-4);
}

.public-header__brand {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: var(--ht-space-1);
  text-decoration: none;
  color: inherit;
}

.public-header__logo {
  display: block;
  width: auto;
  height: calc(var(--ht-space-7) + var(--ht-space-4));
}

.public-header__tagline {
  font-family: var(--ht-font-condensed);
  font-weight: 600;
  font-size: var(--ht-text-2);
  text-transform: uppercase;
  letter-spacing: 0.06em;
}

/* Wide screens: the tagline sits beside the logo, behind a thin rule.
 * On a phone it stays under the logo, where there is room for it. */
@media (min-width: 720px) {
  .public-header__inner {
    align-items: center;
  }

  .public-header__brand {
    flex-direction: row;
    align-items: center;
    gap: var(--ht-space-4);
  }

  .public-header__logo {
    height: calc(var(--ht-space-7) * 2);
  }

  .public-header__tagline {
    padding: var(--ht-space-3) 0 var(--ht-space-3) var(--ht-space-4);
    border-left: var(--ht-line-width) solid color-mix(in srgb, var(--ht-on-brand) 55%, transparent);
  }
}

.public-header__nav {
  display: flex;
  flex-wrap: wrap;
  gap: var(--ht-space-3);
  align-items: center;
}

.public-header__terms,
.public-header__draft {
  display: inline-flex;
  align-items: center;
  min-height: var(--ht-hit-min);
  padding: 0 var(--ht-space-4);
  border-radius: var(--ht-radius-tile);
  font-family: var(--ht-font-condensed);
  font-weight: 600;
  font-size: var(--ht-text-2);
  text-transform: uppercase;
  letter-spacing: 0.04em;
  text-decoration: none;
}

/* Its own solid ground: on wide screens it sits over the gradient's pale
 * end, where white text on the gradient alone would fail NFR-11. */
.public-header__terms {
  background: var(--ht-brand-deep);
  color: var(--ht-on-brand);
  border: 1px solid var(--ht-on-brand);
}

.public-header__draft {
  background: var(--ht-surface);
  color: var(--ht-brand-deep);
}

.public-header a:focus-visible {
  outline: 3px solid var(--ht-on-brand);
  outline-offset: 2px;
}

.public-surface__footer a {
  display: inline-flex;
  align-items: center;
  min-height: var(--ht-hit-min);
}

/* Its own row on every width, set apart from the pages a Customer reads. */
.public-surface__footer .public-surface__staff-link {
  flex: 1 0 100%;
  justify-content: center;
  margin-top: var(--ht-space-2);
  padding-top: var(--ht-space-2);
  border-top: 1px solid var(--ht-line);
}

.public-surface__identity {
  flex: 1 0 100%;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 0 var(--ht-space-4);
  color: var(--ht-ink-muted);
}

.public-surface__footer {
  flex-wrap: wrap;
  margin-top: auto;
  padding: var(--ht-space-5) var(--ht-space-5) calc(var(--ht-space-5) + var(--ht-safe-bottom));
  display: flex;
  gap: var(--ht-space-4);
  justify-content: center;
  font-size: var(--ht-text-2);
  color: var(--ht-ink-muted);
}
</style>
