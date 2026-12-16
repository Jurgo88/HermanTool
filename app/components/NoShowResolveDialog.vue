<!-- C-36 (D-92, FR-28, FR-34; owner decision 16 December 2026). Resolving a
  NoShow: what happened, in the Operator's words, and one of two outcomes —
  „Príde neskôr“ (the Reservation stands and leaves the list) or „Zrušiť –
  neprišiel“ (cancelled, its days released), offered only when the server
  says nothing was paid (`canCancel`). Cancelling is irreversible, so the
  dialog says so on the button itself and the choice is explicit. Four
  states: idle, pending, error (code mapped, never server text), done (the
  parent removes the row once the server confirmed). -->
<script setup lang="ts">
import { sk } from '~/i18n/sk'
import { formatRentalPeriod } from '~/utils/format'
import { getErrorCode } from '~/utils/error-code'
import { phoneHref } from '~/utils/phone'

export interface NoShowTarget {
  reservationId: number
  assetTypeName: string
  customerName: string
  customerPhone: string | null
  period: { startDay: string; endDay: string; startMinute?: number; endMinute?: number }
  canCancel: boolean
}

const props = defineProps<{ target: NoShowTarget | null }>()
const emit = defineEmits<{ close: []; resolved: [reservationId: number] }>()

const handleAuthError = useOperatorAuthError()
const outcome = ref<'later' | 'cancelled'>('later')
const note = ref('')
const pending = ref(false)
const errorCode = ref<string | null>(null)
const noteId = useId()

watch(
  () => props.target,
  () => {
    outcome.value = 'later'
    note.value = ''
    errorCode.value = null
  },
)

async function submit() {
  const target = props.target
  if (!target) return
  pending.value = true
  errorCode.value = null
  try {
    await $fetch(`/api/admin/reservations/${target.reservationId}/no-show-resolution`, {
      method: 'POST',
      body: { outcome: outcome.value, note: note.value },
    })
    emit('resolved', target.reservationId)
  } catch (err: unknown) {
    if ((await handleAuthError(err)) !== 'unhandled') return
    errorCode.value = getErrorCode(err) ?? 'UNKNOWN'
  } finally {
    pending.value = false
  }
}
</script>

<template>
  <AppDialog
    :open="target !== null"
    :title-text="sk.noShowResolve.title"
    class="no-show-resolve"
    @close="emit('close')"
  >
    <form v-if="target" class="no-show-resolve__form" @submit.prevent="submit">
      <div class="no-show-resolve__head">
        <h2 class="no-show-resolve__title">{{ sk.noShowResolve.title }}</h2>
        <button
          type="button"
          class="no-show-resolve__close"
          :aria-label="sk.noShowResolve.closeLabel"
          :disabled="pending"
          @click="emit('close')"
        >
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            aria-hidden="true"
          >
            <path d="M6 6l12 12M18 6 6 18" />
          </svg>
        </button>
      </div>
      <div class="no-show-resolve__who">
        <p class="no-show-resolve__tool">{{ target.assetTypeName }}</p>
        <p class="no-show-resolve__meta">
          {{ target.customerName }} · {{ formatRentalPeriod(target.period) }}
        </p>
        <a
          v-if="target.customerPhone"
          :href="phoneHref(target.customerPhone)"
          class="no-show-resolve__call"
        >
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            aria-hidden="true"
          >
            <path
              d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.5c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z"
            />
          </svg>
          {{ sk.noShowResolve.callAction.replace('{phone}', target.customerPhone) }}
        </a>
      </div>

      <fieldset class="no-show-resolve__choices">
        <legend class="no-show-resolve__legend">{{ sk.noShowResolve.question }}</legend>
        <label class="no-show-resolve__choice">
          <input v-model="outcome" type="radio" value="later" />
          <span>
            <strong>{{ sk.noShowResolve.later }}</strong>
            <span class="no-show-resolve__hint">{{ sk.noShowResolve.laterHint }}</span>
          </span>
        </label>
        <label v-if="target.canCancel" class="no-show-resolve__choice">
          <input v-model="outcome" type="radio" value="cancelled" />
          <span>
            <strong>{{ sk.noShowResolve.cancel }}</strong>
            <span class="no-show-resolve__hint">{{ sk.noShowResolve.cancelHint }}</span>
          </span>
        </label>
        <p v-else class="no-show-resolve__hint no-show-resolve__paid">
          {{ sk.noShowResolve.paidHint }}
        </p>
      </fieldset>

      <div class="no-show-resolve__field">
        <label :for="noteId" class="no-show-resolve__legend">{{
          sk.noShowResolve.noteLabel
        }}</label>
        <textarea
          :id="noteId"
          v-model="note"
          rows="3"
          maxlength="500"
          :placeholder="sk.noShowResolve.notePlaceholder"
        />
      </div>

      <AppAlert v-if="errorCode" :code="errorCode" />

      <div class="no-show-resolve__actions">
        <AppButton type="button" variant="secondary" :disabled="pending" @click="emit('close')">
          {{ sk.noShowResolve.back }}
        </AppButton>
        <AppButton
          type="submit"
          :variant="outcome === 'cancelled' ? 'danger' : 'primary'"
          :pending="pending"
        >
          {{
            outcome === 'cancelled' ? sk.noShowResolve.submitCancel : sk.noShowResolve.submitLater
          }}
        </AppButton>
      </div>
    </form>
  </AppDialog>
</template>

<style scoped>
dialog.no-show-resolve {
  width: min(32rem, calc(100vw - var(--ht-space-6)));
  max-width: min(32rem, calc(100vw - var(--ht-space-6)));
  padding: var(--ht-space-5);
}

.no-show-resolve__form {
  display: flex;
  flex-direction: column;
  gap: var(--ht-space-4);
}

.no-show-resolve__head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--ht-space-3);
}

/* The way out, where every dialog has it; Esc and Späť do the same. */
.no-show-resolve__close {
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: var(--ht-hit-min);
  height: var(--ht-hit-min);
  margin: calc(-1 * var(--ht-space-2)) calc(-1 * var(--ht-space-2)) 0 0;
  border: 0;
  border-radius: var(--ht-radius-card);
  background: transparent;
  color: var(--ht-ink-muted);
  cursor: pointer;
}

.no-show-resolve__close:hover {
  background: var(--ht-surface-sunk);
  color: var(--ht-ink);
}

.no-show-resolve__close:focus-visible {
  outline: var(--ht-focus-ring-width) solid var(--ht-signal-deep);
  outline-offset: var(--ht-focus-ring-offset);
}

.no-show-resolve__title {
  margin: 0;
  font-size: var(--ht-text-4);
}

.no-show-resolve__who {
  display: flex;
  flex-direction: column;
  gap: var(--ht-space-1);
  padding: var(--ht-space-3);
  border-radius: var(--ht-radius-card);
  background: var(--ht-paper);
}

.no-show-resolve__tool,
.no-show-resolve__meta {
  margin: 0;
}

.no-show-resolve__tool {
  font-weight: 600;
}

.no-show-resolve__meta {
  color: var(--ht-ink-muted);
  font-size: var(--ht-text-2);
}

.no-show-resolve__call {
  align-self: flex-start;
  display: inline-flex;
  align-items: center;
  gap: var(--ht-space-2);
  min-height: var(--ht-hit-min);
  color: var(--ht-brand);
  font-weight: 600;
  text-decoration: none;
}

.no-show-resolve__choices {
  display: flex;
  flex-direction: column;
  gap: var(--ht-space-2);
  margin: 0;
  padding: 0;
  border: 0;
}

.no-show-resolve__legend {
  margin-bottom: var(--ht-space-2);
  font-weight: 600;
}

.no-show-resolve__choice {
  display: flex;
  align-items: flex-start;
  gap: var(--ht-space-3);
  padding: var(--ht-space-3);
  border: var(--ht-line-width) solid var(--ht-line);
  border-radius: var(--ht-radius-card);
  cursor: pointer;
}

.no-show-resolve__choice:has(input:checked) {
  border-color: var(--ht-brand);
  background: var(--ht-brand-tint);
}

.no-show-resolve__choice input {
  margin-top: 3px;
  width: var(--ht-control-check-size);
  height: var(--ht-control-check-size);
  accent-color: var(--ht-brand);
}

.no-show-resolve__choice > span {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.no-show-resolve__hint {
  color: var(--ht-ink-muted);
  font-size: var(--ht-text-2);
}

.no-show-resolve__paid {
  margin: 0;
}

.no-show-resolve__field {
  display: flex;
  flex-direction: column;
}

.no-show-resolve__field textarea {
  padding: var(--ht-space-2) var(--ht-space-3);
  border: var(--ht-line-width) solid var(--ht-line-strong);
  border-radius: var(--ht-radius-card);
  font: inherit;
  resize: vertical;
}

.no-show-resolve__actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: var(--ht-space-2);
}

.no-show-resolve__call:focus-visible {
  outline: var(--ht-focus-ring-width) solid var(--ht-signal-deep);
  outline-offset: var(--ht-focus-ring-offset);
}
</style>
