<script setup lang="ts">
// D-82: where the e-mailed sign-in link lands. Opening the page posts the
// code once; the server exchanges it with this browser's PKCE verifier and
// sets the Customer's own cookies. Then on to /profil.
import { sk } from '~/i18n/sk'

definePageMeta({ layout: 'public', hero: true })
useHead({ title: sk.customerProfile.verify.title })

const route = useRoute()
const failed = ref(false)
const { load } = useCustomerProfile()

onMounted(async () => {
  const code = typeof route.query.code === 'string' ? route.query.code : ''
  if (!code) {
    failed.value = true
    return
  }
  try {
    const result = await $fetch<{ created: boolean; linkedGroups: number }>(
      '/api/customer/session/verify',
      { method: 'POST', body: { code } },
    )
    await load(true)
    await navigateTo({
      path: '/profil',
      query: result.linkedGroups > 0 ? { pripojene: String(result.linkedGroups) } : {},
      replace: true,
    })
  } catch {
    failed.value = true
  }
})
</script>

<template>
  <main class="customer-verify">
    <PublicHero narrow>
      <h1>
        {{ failed ? sk.customerProfile.verify.failedTitle : sk.customerProfile.verify.title }}
      </h1>
    </PublicHero>
    <section v-if="failed" class="customer-verify__card">
      <p>{{ sk.customerProfile.verify.failed }}</p>
      <NuxtLink to="/prihlasenie" class="customer-verify__retry">{{
        sk.customerProfile.verify.retryAction
      }}</NuxtLink>
    </section>
  </main>
</template>

<style scoped>
.customer-verify {
  width: 100%;
}

.customer-verify__card {
  position: relative;
  box-sizing: border-box;
  max-width: 520px;
  margin: calc(var(--ht-hero-overlap) * -1) auto var(--ht-space-6);
  padding: var(--ht-space-5) var(--ht-space-4);
  display: grid;
  gap: var(--ht-space-3);
  background: var(--ht-surface);
  border-radius: var(--ht-radius-card);
  box-shadow: var(--ht-shadow-card);
}

.customer-verify__card p {
  margin: 0;
}

.customer-verify__retry {
  font-weight: 600;
}
</style>
