<script setup lang="ts">
// S-07, FR-38, D-52, D-35. The owner's draft of the rental terms (OQ #1),
// shown in the `draft.` slot until legal review approves it. Its version
// is what checkout records on acceptance (D-35). Referenced from checkout
// (S-03) and the site footer. A body part is a paragraph (string), a list
// (array) or an emphasised paragraph ({ emphasis }, #248).
import { sk } from '~/i18n/sk'
import { formatOpeningHours, formatOpeningHoursInline } from '~/utils/format'

definePageMeta({ layout: 'public' })

const terms = sk.draft.terms
const sectionId = (index: number) => `clanok-${index + 1}`

// #303, #301: the opening hours (also the pickup and return hours), phone
// and e-mail come from the Tenant settings, so the terms never disagree
// with S-01 and admin is the one place to change them.
const { data: shopInfo } = await useShopInfo()
const shopDetails = computed(() => {
  const hours = shopInfo.value?.openingHours
  return {
    openingHours: hours
      ? formatOpeningHoursInline(
          formatOpeningHours(hours, sk.shopInfo.weekdayShort),
          sk.shopInfo.closed,
        )
      : sk.legalTerms.notSet,
    phone: shopInfo.value?.phone ?? sk.legalTerms.notSet,
    email: shopInfo.value?.email ?? sk.legalTerms.notSet,
  }
})
// A list entry or paragraph; the template's narrowing does not reach here.
function fill(part: TermsPart | string): string {
  return String(part)
    .replace('{openingHours}', shopDetails.value.openingHours)
    .replace('{phone}', shopDetails.value.phone)
    .replace('{email}', shopDetails.value.email)
}

type TermsPart = string | readonly string[] | { readonly emphasis: string }
function isEmphasis(part: TermsPart): part is { readonly emphasis: string } {
  return typeof part === 'object' && 'emphasis' in part
}

function print() {
  window.print()
}
</script>

<template>
  <div class="legal-shell">
    <header class="legal-head">
      <h1 class="legal-head__title">{{ sk.legalTerms.title }}</h1>
      <p class="legal-head__meta">
        {{ terms.dateLabel }} · {{ sk.legalTerms.versionLabel.replace('{version}', terms.version) }}
      </p>
    </header>
  <main class="legal-page">

    <DraftNotice>
      <p>{{ sk.draft.termsPageBody }}</p>
    </DraftNotice>

    <nav class="legal-page__contents" :aria-label="terms.contentsHeading">
      <h2 class="legal-page__contents-heading">{{ terms.contentsHeading }}</h2>
      <ol>
        <li v-for="(section, index) in terms.sections" :key="section.heading">
          <a :href="`#${sectionId(index)}`">{{ section.heading }}</a>
        </li>
      </ol>
    </nav>

    <section
      v-for="(section, index) in terms.sections"
      :id="sectionId(index)"
      :key="section.heading"
      class="legal-page__section"
    >
      <h2>{{ section.heading }}</h2>
      <template v-for="(part, partIndex) in section.body" :key="partIndex">
        <p v-if="isEmphasis(part)" class="legal-page__emphasis">
          <strong>{{ part.emphasis }}</strong>
        </p>
        <ul v-else-if="Array.isArray(part)">
          <li v-for="entry in part" :key="entry">{{ fill(entry) }}</li>
        </ul>
        <p v-else>{{ fill(part) }}</p>
      </template>
    </section>

    <div class="legal-page__actions">
      <AppButton variant="secondary" @click="print">{{ sk.legalTerms.printAction }}</AppButton>
      <NuxtLink to="/"><AppButton variant="quiet">{{ sk.legalTerms.backToCatalogAction }}</AppButton></NuxtLink>
    </div>
  </main>
  </div>
</template>

<style scoped>
.legal-shell {
  width: 100%;
}

.legal-head {
  box-sizing: border-box;
  width: calc(100% - var(--ht-space-4) * 2);
  max-width: 680px;
  margin: 0 auto;
  padding: var(--ht-space-5) 0 var(--ht-space-4);
}

.legal-head__title {
  margin: 0;
}

.legal-head__meta {
  margin: var(--ht-space-1) 0 0;
  color: var(--ht-ink-muted);
  font-size: var(--ht-text-2);
}

/* One reading card. */
.legal-page {
  box-sizing: border-box;
  width: calc(100% - var(--ht-space-4) * 2);
  max-width: 680px;
  margin: 0 auto var(--ht-space-7);
  padding: var(--ht-space-5) var(--ht-space-4);
  display: flex;
  flex-direction: column;
  gap: var(--ht-space-5);
  line-height: 1.6;
  background: var(--ht-surface);
  border-radius: var(--ht-radius-card);
  box-shadow: var(--ht-shadow-card);
}

@media (min-width: 720px) {
  .legal-page {
    padding: var(--ht-space-6);
  }
}

.legal-page__contents {
  padding: var(--ht-space-4);
  background: var(--ht-paper);
  border-radius: var(--ht-radius-card);
}

.legal-page__contents-heading {
  margin: 0 0 var(--ht-space-2);
  font-size: var(--ht-text-3);
}

.legal-page__contents ol {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
}

.legal-page__contents a {
  display: flex;
  align-items: center;
  min-height: var(--ht-hit-min);
}

.legal-page__section {
  scroll-margin-top: var(--ht-space-5);
}

.legal-page__section h2 {
  margin: 0 0 var(--ht-space-2);
  font-size: var(--ht-text-4);
}

.legal-page__section p,
.legal-page__section ul {
  margin: 0 0 var(--ht-space-3);
}

.legal-page__section ul {
  padding-left: var(--ht-space-5);
}

/* #248: the owner's "treat it as your own" line, in the danger tone as
 * asked. The rule and bold weight carry it too, so it does not rely on
 * colour alone, and it stays legible on a black-and-white print. */
.legal-page__section .legal-page__emphasis {
  padding-left: var(--ht-space-3);
  border-left: calc(var(--ht-line-width) * 3) solid var(--ht-danger);
  color: var(--ht-danger);
}

.legal-page__actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--ht-space-3);
}

@media print {
  .legal-page__contents,
  .legal-page__actions {
    display: none;
  }

  .legal-page__section {
    break-inside: avoid-page;
  }
}
</style>
