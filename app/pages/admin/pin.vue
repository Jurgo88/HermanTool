<script setup lang="ts">
// S-22, F8, FR-36; issue for WP-5.2. Server route already existed
// (POST /api/operators/pin) — this is its first UI. Self-service only
// (D-22): an Operator sets their OWN PIN, never another's; there is no
// admin surface to look one up or reset it for someone else.
import { sk } from '~/i18n/sk'
import { getErrorCode } from '~/utils/error-code'

definePageMeta({ layout: 'admin' })

const pin = ref('')
const confirmPin = ref('')
const errorCode = ref<string | null>(null)
const errorMessage = ref<string | null>(null)
const success = ref(false)
const submitting = ref(false)

const handleAuthError = useOperatorAuthError()

async function submit() {
  errorCode.value = null
  errorMessage.value = null
  success.value = false

  if (pin.value !== confirmPin.value) {
    errorMessage.value = sk.adminPin.mismatchError
    return
  }

  submitting.value = true
  try {
    await $fetch('/api/operators/pin', { method: 'POST', body: { pin: pin.value } })
    success.value = true
    pin.value = ''
    confirmPin.value = ''
  } catch (err: unknown) {
    if ((await handleAuthError(err)) !== 'unhandled') return
    errorCode.value = getErrorCode(err) ?? 'UNKNOWN'
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <main class="admin-pin">
    <h1 class="admin-pin__title">{{ sk.adminPin.title }}</h1>
    <p class="admin-pin__intro">{{ sk.adminPin.intro }}</p>
    <AppAlert :code="errorCode" :message="errorMessage" />
    <AppAlert v-if="success" variant="ok" :message="sk.adminPin.success" />

    <form class="admin-pin__card" @submit.prevent="submit">
      <AppField :label="sk.adminPin.pinLabel">
        <template #default="slotProps">
          <input
            :id="slotProps.id"
            v-model="pin"
            type="password"
            inputmode="numeric"
            autocomplete="off"
            minlength="4"
            required
          />
        </template>
      </AppField>
      <AppField :label="sk.adminPin.confirmLabel">
        <template #default="slotProps">
          <input
            :id="slotProps.id"
            v-model="confirmPin"
            type="password"
            inputmode="numeric"
            autocomplete="off"
            minlength="4"
            required
          />
        </template>
      </AppField>
      <AppButton type="submit" variant="primary" :pending="submitting">
        {{ submitting ? sk.adminPin.submitting : sk.adminPin.submitAction }}
      </AppButton>
    </form>
  </main>
</template>

<style scoped>
.admin-pin {
  box-sizing: border-box;
  /* Admin review (D-95): aligned with the bar like every admin page. */
  max-width: var(--ht-admin-page-width);
  margin: 0 auto;
  padding: var(--ht-space-5) var(--ht-space-4) var(--ht-space-7);
  display: flex;
  flex-direction: column;
  gap: var(--ht-space-4);
}

.admin-pin > * {
  max-width: 28rem;
}

.admin-pin__title {
  margin: 0;
  font-size: var(--ht-text-5);
}

.admin-pin__intro {
  margin: 0;
  color: var(--ht-ink-muted);
}

.admin-pin__card {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  padding: var(--ht-space-4);
  background: var(--ht-surface);
  border: var(--ht-line-width) solid var(--ht-line);
  border-radius: var(--ht-radius-card);
}

.admin-pin__card :deep(.app-field) {
  align-self: stretch;
}
</style>
