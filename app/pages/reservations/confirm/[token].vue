<script setup lang="ts">
// S-26 (D-65, D-28, D-83): the Customer follows the e-mailed link and the
// page confirms the ReservationGroup as soon as it opens in a browser — no
// second click. The confirmation is still a POST sent by this page's script,
// never the GET of the link, so a mail scanner that only fetches the link
// confirms nobody; a headless browser that announces itself
// (`navigator.webdriver`) gets the button instead of the automatic POST.
// The button stays as the retry after an error. The page shows what the
// server answered and nothing it did not confirm (§7.1).
import { sk } from '~/i18n/sk'
import { getErrorCode } from '~/utils/error-code'

definePageMeta({ layout: 'public', hero: true })

const route = useRoute()
const token = String(route.params.token ?? '')

// 'pending' from the start: the page is about to confirm on mount, so the
// button must not flash first. Only an automated browser falls back to idle.
const status = ref<'idle' | 'pending' | 'confirmed' | 'error'>('pending')
const alreadyConfirmed = ref(false)
const error = ref<string | null>(null)

async function confirm() {
  status.value = 'pending'
  error.value = null
  try {
    const answer = await $fetch<{ confirmed: boolean; alreadyConfirmed?: boolean }>(
      `/api/public/on-site-confirmation/${encodeURIComponent(token)}`,
      { method: 'POST' },
    )
    alreadyConfirmed.value = answer.alreadyConfirmed === true
    status.value = 'confirmed'
  } catch (err) {
    const code = getErrorCode(err)
    error.value =
      (code ? (sk.errors.customer as Record<string, string>)[code] : undefined) ??
      sk.common.somethingWentWrong
    status.value = 'error'
  }
}

onMounted(() => {
  if (navigator.webdriver) {
    status.value = 'idle'
    return
  }
  void confirm()
})
</script>

<template>
  <main class="on-site-confirm">
    <PublicHero>
      <h1>
        {{
          status === 'confirmed'
            ? sk.onSiteConfirmation.confirmedTitle
            : sk.onSiteConfirmation.title
        }}
      </h1>
      <p v-if="status !== 'confirmed'">{{ sk.onSiteConfirmation.lead }}</p>
    </PublicHero>

    <section class="on-site-confirm__card">
      <template v-if="status === 'confirmed'">
        <p role="status">
          {{
            alreadyConfirmed
              ? sk.onSiteConfirmation.alreadyConfirmedBody
              : sk.onSiteConfirmation.confirmedBody
          }}
        </p>
        <NuxtLink to="/">
          <AppButton variant="secondary">{{ sk.onSiteConfirmation.backToCatalogAction }}</AppButton>
        </NuxtLink>
      </template>
      <template v-else>
        <AppAlert :message="error" />
        <AppButton
          variant="primary"
          size="counter"
          :pending="status === 'pending'"
          @click="confirm"
        >
          {{
            status === 'pending'
              ? sk.onSiteConfirmation.confirming
              : status === 'error'
                ? sk.onSiteConfirmation.retryAction
                : sk.onSiteConfirmation.confirmAction
          }}
        </AppButton>
      </template>
    </section>
  </main>
</template>

<style scoped>
.on-site-confirm {
  width: 100%;
}

.on-site-confirm__card {
  box-sizing: border-box;
  max-width: 680px;
  margin: calc(var(--ht-hero-overlap) * -1) auto 0;
  padding: var(--ht-space-5) var(--ht-space-4);
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: var(--ht-space-3);
  background: var(--ht-surface);
  border-radius: var(--ht-radius-card);
  box-shadow: var(--ht-shadow-card);
  position: relative;
}
</style>
