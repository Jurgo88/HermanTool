<!-- D-98 (#385; supersedes D-42's "no banner"). The public surface's cookie
  choice: shown until the Visitor chooses, again from the footer's
  „Nastavenia cookies“. Accepting and refusing are equally prominent and one
  click each; nothing optional loads before a choice (the Google map, D-97;
  analytics once added). The choice stays in this browser only
  (app/plugins/consent.client.ts). -->
<script setup lang="ts">
import { sk } from '~/i18n/sk'
import { OPTIONAL_CONSENT_CATEGORIES, type ConsentCategory } from '~/utils/consent'

const { choice, needsChoice, settingsOpen, acceptAll, rejectAll, save, openSettings } = useConsent()

// The settings dialog edits a copy, so closing it changes nothing.
const draft = ref<Record<ConsentCategory, boolean>>(blankDraft())

function blankDraft(): Record<ConsentCategory, boolean> {
  return Object.fromEntries(
    OPTIONAL_CONSENT_CATEGORIES.map((c) => [c, choice.value?.categories[c] ?? false]),
  ) as Record<ConsentCategory, boolean>
}

watch(settingsOpen, (open) => {
  if (open) draft.value = blankDraft()
})
</script>

<template>
  <section
    v-if="needsChoice && !settingsOpen"
    class="cookie-consent"
    role="region"
    :aria-label="sk.cookieConsent.bannerLabel"
  >
    <div class="cookie-consent__inner">
      <p class="cookie-consent__text">
        {{ sk.cookieConsent.text }}
        <NuxtLink to="/sukromie">{{ sk.cookieConsent.privacyLink }}</NuxtLink>
      </p>
      <div class="cookie-consent__actions">
        <AppButton variant="secondary" @click="rejectAll">{{
          sk.cookieConsent.rejectAll
        }}</AppButton>
        <AppButton variant="secondary" @click="acceptAll">{{
          sk.cookieConsent.acceptAll
        }}</AppButton>
        <AppButton variant="quiet" @click="openSettings">{{ sk.cookieConsent.settings }}</AppButton>
      </div>
    </div>
  </section>

  <AppDialog
    :open="settingsOpen"
    :title-text="sk.cookieConsent.settingsTitle"
    @close="settingsOpen = false"
  >
    <form class="cookie-consent__settings" @submit.prevent="save(draft)">
      <h2>{{ sk.cookieConsent.settingsTitle }}</h2>
      <label class="cookie-consent__category">
        <input type="checkbox" checked disabled />
        <span>
          <strong>{{ sk.cookieConsent.necessary.label }}</strong>
          <span class="cookie-consent__hint">{{ sk.cookieConsent.necessary.description }}</span>
        </span>
      </label>
      <label
        v-for="category in OPTIONAL_CONSENT_CATEGORIES"
        :key="category"
        class="cookie-consent__category"
      >
        <input v-model="draft[category]" type="checkbox" :name="`consent-${category}`" />
        <span>
          <strong>{{ sk.cookieConsent.categories[category].label }}</strong>
          <span class="cookie-consent__hint">{{
            sk.cookieConsent.categories[category].description
          }}</span>
        </span>
      </label>
      <div class="cookie-consent__actions">
        <AppButton variant="secondary" @click="rejectAll">{{
          sk.cookieConsent.rejectAll
        }}</AppButton>
        <AppButton variant="secondary" @click="acceptAll">{{
          sk.cookieConsent.acceptAll
        }}</AppButton>
        <AppButton type="submit">{{ sk.cookieConsent.save }}</AppButton>
      </div>
    </form>
  </AppDialog>
</template>

<style scoped>
.cookie-consent {
  position: fixed;
  inset: auto 0 0 0;
  z-index: 40;
  padding: var(--ht-space-3) max(var(--ht-space-4), var(--ht-safe-right))
    calc(var(--ht-space-3) + var(--ht-safe-bottom)) max(var(--ht-space-4), var(--ht-safe-left));
  background: var(--ht-surface);
  color: var(--ht-ink);
  border-top: var(--ht-line-width) solid var(--ht-line-strong);
  box-shadow: var(--ht-shadow-raised);
}

.cookie-consent__inner {
  max-width: 1200px;
  margin: 0 auto;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--ht-space-3);
}

.cookie-consent__text {
  margin: 0;
  flex: 1 1 28rem;
}

.cookie-consent__actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--ht-space-2);
}

.cookie-consent__settings {
  display: flex;
  flex-direction: column;
  gap: var(--ht-space-3);
}

.cookie-consent__settings h2 {
  margin: 0;
  font-size: var(--ht-text-3);
}

.cookie-consent__category {
  display: flex;
  gap: var(--ht-space-2);
  align-items: flex-start;
}

.cookie-consent__category > span {
  display: flex;
  flex-direction: column;
  gap: var(--ht-space-1);
}

.cookie-consent__hint {
  color: var(--ht-ink-muted);
}
</style>
