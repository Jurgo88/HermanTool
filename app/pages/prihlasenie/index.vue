<script setup lang="ts">
// D-82: sign-in to the optional CustomerProfile by an e-mail link. The
// answer never says whether the e-mail is known; the link is opened in this
// browser within 10 minutes (PKCE).
import { sk } from '~/i18n/sk'
import { getErrorCode } from '~/utils/error-code'

definePageMeta({ layout: 'public', hero: true })
useHead({ title: sk.customerProfile.signIn.title })

const email = ref('')
const status = ref<'idle' | 'pending' | 'sent' | 'error'>('idle')
const error = ref<string | null>(null)

async function send() {
  status.value = 'pending'
  error.value = null
  try {
    await $fetch('/api/customer/session/link', { method: 'POST', body: { email: email.value } })
    status.value = 'sent'
  } catch (err) {
    error.value =
      getErrorCode(err) === 'InvalidEmailError'
        ? sk.customerProfile.signIn.invalidEmail
        : sk.common.somethingWentWrong
    status.value = 'error'
  }
}
</script>

<template>
  <main class="customer-sign-in">
    <PublicHero narrow>
      <h1>{{ sk.customerProfile.signIn.title }}</h1>
    </PublicHero>
    <section class="customer-sign-in__card">
      <template v-if="status === 'sent'">
        <h2>{{ sk.customerProfile.signIn.sentTitle }}</h2>
        <p role="status">{{ sk.customerProfile.signIn.sent.replace('{email}', email) }}</p>
        <AppButton variant="secondary" @click="status = 'idle'">
          {{ sk.customerProfile.signIn.sendAgainAction }}
        </AppButton>
      </template>
      <form v-else class="customer-sign-in__form" @submit.prevent="send">
        <p>{{ sk.customerProfile.signIn.lead }}</p>
        <AppField :label="sk.customerProfile.signIn.emailLabel">
          <template #default="slotProps">
            <input
              :id="slotProps.id"
              v-model="email"
              type="email"
              autocomplete="email"
              inputmode="email"
              required
            />
          </template>
        </AppField>
        <AppAlert :message="error" />
        <AppButton type="submit" variant="primary" :pending="status === 'pending'">
          {{ sk.customerProfile.signIn.action }}
        </AppButton>
        <p class="customer-sign-in__note">{{ sk.customerProfile.signIn.voluntary }}</p>
      </form>
      <NuxtLink to="/">{{ sk.customerProfile.signIn.backToCatalogAction }}</NuxtLink>
    </section>
  </main>
</template>

<style scoped>
.customer-sign-in {
  width: 100%;
}

.customer-sign-in__card {
  position: relative;
  box-sizing: border-box;
  max-width: 520px;
  margin: calc(var(--ht-hero-overlap) * -1) auto var(--ht-space-6);
  padding: var(--ht-space-5) var(--ht-space-4);
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: var(--ht-space-3);
  background: var(--ht-surface);
  border-radius: var(--ht-radius-card);
  box-shadow: var(--ht-shadow-card);
}

.customer-sign-in__card h2 {
  margin: 0;
  font-size: var(--ht-text-4);
}

.customer-sign-in__card p {
  margin: 0;
}

.customer-sign-in__form {
  display: grid;
  gap: var(--ht-space-3);
  width: 100%;
}

.customer-sign-in__note {
  color: var(--ht-ink-muted);
  font-size: var(--ht-text-2);
}
</style>
