<script setup lang="ts">
// S-27 (D-59; #301): the phone and e-mail shown on the public surface —
// S-01, the footer and the terms. Blank = not shown. The server validates
// and normalises; the page only mirrors the rule for an early hint.
import { sk } from '~/i18n/sk'
import { getErrorCode } from '~/utils/error-code'

const props = defineProps<{ phone: string | null; email: string | null }>()

const phone = ref(props.phone ?? '')
const email = ref(props.email ?? '')
const state = ref<'idle' | 'pending' | 'saved' | 'error'>('idle')
const errorMessage = ref<string | null>(null)

const phoneValid = computed(
  () => phone.value.trim() === '' || /^\+?[0-9 ]{6,20}$/.test(phone.value.trim()),
)
const emailValid = computed(
  () => email.value.trim() === '' || /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.value.trim()),
)
const valid = computed(() => phoneValid.value && emailValid.value)

async function save() {
  if (!valid.value) return
  state.value = 'pending'
  errorMessage.value = null
  try {
    const saved = await $fetch<{ publicPhone: string | null; publicEmail: string | null }>(
      '/api/admin/settings/public-contact',
      {
        method: 'PUT',
        body: { phone: phone.value.trim() || null, email: email.value.trim() || null },
      },
    )
    phone.value = saved.publicPhone ?? ''
    email.value = saved.publicEmail ?? ''
    state.value = 'saved'
  } catch (err) {
    const code = getErrorCode(err)
    errorMessage.value =
      (code ? (sk.errors.operator as Record<string, string>)[code] : undefined) ??
      sk.common.somethingWentWrong
    state.value = 'error'
  }
}
</script>

<template>
  <section class="contact" aria-labelledby="settings-contact-heading">
    <h2 id="settings-contact-heading">{{ sk.adminSettings.contactHeading }}</h2>
    <p class="contact__note">{{ sk.adminSettings.contactIntro }}</p>
    <form class="contact__form" @submit.prevent="save">
      <div class="contact__pair">
        <label class="contact__field">
          <span>{{ sk.adminSettings.contactPhoneLabel }}</span>
          <input
            v-model="phone"
            type="tel"
            autocomplete="off"
            :aria-invalid="phoneValid ? undefined : 'true'"
            @input="state = 'idle'"
          />
        </label>
        <label class="contact__field">
          <span>{{ sk.adminSettings.contactEmailLabel }}</span>
          <input
            v-model="email"
            type="email"
            autocomplete="off"
            :aria-invalid="emailValid ? undefined : 'true'"
            @input="state = 'idle'"
          />
        </label>
      </div>
      <p v-if="!valid" class="contact__error" role="alert">{{ sk.adminSettings.contactInvalid }}</p>
      <div>
        <AppButton type="submit" :pending="state === 'pending'" :disabled="!valid">
          {{ sk.adminSettings.saveAction }}
        </AppButton>
      </div>
      <p v-if="state === 'saved'" class="contact__saved" role="status">
        {{ sk.adminSettings.saved }}
      </p>
      <AppAlert v-if="state === 'error'" :message="errorMessage" />
    </form>
  </section>
</template>

<style scoped>
.contact {
  display: flex;
  flex-direction: column;
  gap: var(--ht-space-3);
  padding: var(--ht-space-4);
  background: var(--ht-surface);
  border: var(--ht-line-width) solid var(--ht-line);
  border-radius: var(--ht-radius-card);
}

.contact h2 {
  margin: 0;
  font-size: var(--ht-text-4);
}

.contact__note {
  margin: 0;
  color: var(--ht-ink-muted);
}

.contact__form {
  display: flex;
  flex-direction: column;
  gap: var(--ht-space-4);
}

.contact__pair {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(14rem, 1fr));
  gap: var(--ht-space-3);
}

.contact__field {
  display: flex;
  flex-direction: column;
  gap: var(--ht-space-1);
}

.contact__field > span {
  font-weight: 600;
}

.contact__field input {
  min-height: var(--ht-hit-min);
}

.contact__error {
  margin: 0;
  color: var(--ht-danger);
}

.contact__saved {
  margin: 0;
  color: var(--ht-ok);
}
</style>
