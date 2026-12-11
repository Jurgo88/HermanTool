<!-- S-23, #313 (NFR-09, FR-34). The re-authentication prompt: the Operator's
  sign-in ended while they were working, so the password is asked for over
  the page instead of sending them to /login and losing what they had
  open. One instance per layout (admin, counter); every page reaches it
  through useOperatorAuthError. Esc does not dismiss it — losing the page
  by accident is exactly what it exists to prevent; the explicit
  "go to sign-in" action does. -->
<script setup lang="ts">
import { sk } from '~/i18n/sk'
import { reauthOutcome } from '~/utils/operator-auth-error'

const { state, settle } = useOperatorReauth()

const email = ref('')
const password = ref('')
const submitting = ref(false)
const failed = ref(false)

// AppDialog follows `visible`; it lags state.open by a tick when Esc closes
// the native dialog, so the prompt can be shown again.
const visible = ref(false)
watch(
  () => state.value.open,
  (open) => {
    visible.value = open
    if (open) {
      password.value = ''
      failed.value = false
    }
  },
)

function onNativeClose() {
  if (!state.value.open) return
  visible.value = false
  nextTick(() => {
    visible.value = state.value.open
  })
}

// The Operator the page belongs to, when OperatorBar has not recorded it
// (counter pages without the bar).
onMounted(async () => {
  if (state.value.operatorId) return
  try {
    const me = await $fetch<{ id: string }>('/api/operators/me')
    state.value.operatorId = me.id
  } catch {
    // Unknown: a sign-in through the prompt then reloads the page (FR-34).
  }
})

async function submit() {
  failed.value = false
  submitting.value = true
  try {
    const result = await $fetch<{ operatorId: string }>('/api/auth/login', {
      method: 'POST',
      body: { email: email.value, password: password.value },
    })
    const answer = reauthOutcome(state.value.operatorId, result.operatorId)
    state.value.operatorId = result.operatorId
    settle(answer)
  } catch {
    failed.value = true
  } finally {
    submitting.value = false
    password.value = ''
  }
}
</script>

<template>
  <AppDialog :open="visible" :title-text="sk.reauth.title" @close="onNativeClose">
    <form class="reauth" @submit.prevent="submit">
      <h2 class="reauth__title">{{ sk.reauth.title }}</h2>
      <p class="reauth__lead">{{ sk.reauth.lead }}</p>
      <AppField :label="sk.login.email">
        <template #default="slotProps">
          <input :id="slotProps.id" v-model="email" type="email" autocomplete="username" required />
        </template>
      </AppField>
      <AppField :label="sk.login.password">
        <template #default="slotProps">
          <input
            :id="slotProps.id"
            v-model="password"
            type="password"
            autocomplete="current-password"
            required
          />
        </template>
      </AppField>
      <AppAlert :message="failed ? sk.login.invalidCredentials : null" />
      <div class="reauth__actions">
        <AppButton type="submit" variant="primary" :pending="submitting">
          {{ sk.login.submit }}
        </AppButton>
        <AppButton type="button" variant="quiet" @click="settle('cancelled')">
          {{ sk.reauth.toLoginAction }}
        </AppButton>
      </div>
    </form>
  </AppDialog>
</template>

<style scoped>
.reauth {
  display: grid;
  gap: var(--ht-space-3);
}

.reauth__title {
  margin: 0;
  font-size: var(--ht-text-4);
}

.reauth__lead {
  margin: 0;
  color: var(--ht-ink-muted);
}

.reauth__actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--ht-space-2);
}
</style>
