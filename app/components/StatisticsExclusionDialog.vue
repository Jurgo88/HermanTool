<!-- C-38 (D-94, FR-34; owner decision 16 December 2026). Keeping a
  ReservationGroup out of Štatistiky — the owner's own trials on the
  production database. Nothing about the Reservations changes; the dialog
  says so. Reversible from the same row, so no PIN and no danger tone. Four
  states: idle, pending, error (code mapped, never server text), done (the
  parent shows the mark once the server confirmed). -->
<script setup lang="ts">
import { sk } from '~/i18n/sk'
import { getErrorCode } from '~/utils/error-code'

export interface StatisticsExclusionTarget {
  reservationGroupId: number
  customerName: string
  assetTypeNames: string[]
}

const props = defineProps<{ target: StatisticsExclusionTarget | null }>()
const emit = defineEmits<{ close: []; excluded: [reservationGroupId: number] }>()

const handleAuthError = useOperatorAuthError()
const note = ref('')
const pending = ref(false)
const errorCode = ref<string | null>(null)
const noteId = useId()

watch(
  () => props.target,
  () => {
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
    await $fetch(
      `/api/admin/reservation-groups/${target.reservationGroupId}/statistics-exclusion`,
      {
        method: 'POST',
        body: { excluded: true, note: note.value },
      },
    )
    emit('excluded', target.reservationGroupId)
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
    :title-text="sk.statisticsExclusion.title"
    class="statistics-exclusion"
    @close="emit('close')"
  >
    <form v-if="target" class="statistics-exclusion__form" @submit.prevent="submit">
      <div class="statistics-exclusion__head">
        <h2 class="statistics-exclusion__title">{{ sk.statisticsExclusion.title }}</h2>
        <button
          type="button"
          class="statistics-exclusion__close"
          :aria-label="sk.statisticsExclusion.closeLabel"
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

      <div class="statistics-exclusion__who">
        <p class="statistics-exclusion__name">{{ target.customerName }}</p>
        <p class="statistics-exclusion__meta">{{ target.assetTypeNames.join(', ') }}</p>
      </div>

      <p class="statistics-exclusion__lead">{{ sk.statisticsExclusion.lead }}</p>

      <div class="statistics-exclusion__field">
        <label :for="noteId" class="statistics-exclusion__label">{{
          sk.statisticsExclusion.noteLabel
        }}</label>
        <textarea
          :id="noteId"
          v-model="note"
          rows="2"
          maxlength="500"
          :placeholder="sk.statisticsExclusion.notePlaceholder"
        />
      </div>

      <AppAlert v-if="errorCode" :code="errorCode" />

      <div class="statistics-exclusion__actions">
        <AppButton type="button" variant="secondary" :disabled="pending" @click="emit('close')">
          {{ sk.statisticsExclusion.back }}
        </AppButton>
        <AppButton type="submit" :pending="pending">
          {{ sk.statisticsExclusion.submit }}
        </AppButton>
      </div>
    </form>
  </AppDialog>
</template>

<style scoped>
dialog.statistics-exclusion {
  width: min(30rem, calc(100vw - var(--ht-space-6)));
  max-width: min(30rem, calc(100vw - var(--ht-space-6)));
  padding: var(--ht-space-5);
}

.statistics-exclusion__form {
  display: flex;
  flex-direction: column;
  gap: var(--ht-space-4);
}

.statistics-exclusion__head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--ht-space-3);
}

.statistics-exclusion__title {
  margin: 0;
  font-size: var(--ht-text-4);
}

.statistics-exclusion__close {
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

.statistics-exclusion__close:hover {
  background: var(--ht-surface-sunk);
  color: var(--ht-ink);
}

.statistics-exclusion__close:focus-visible {
  outline: var(--ht-focus-ring-width) solid var(--ht-signal-deep);
  outline-offset: var(--ht-focus-ring-offset);
}

.statistics-exclusion__who {
  display: flex;
  flex-direction: column;
  gap: var(--ht-space-1);
  padding: var(--ht-space-3);
  border-radius: var(--ht-radius-card);
  background: var(--ht-paper);
}

.statistics-exclusion__name,
.statistics-exclusion__meta,
.statistics-exclusion__lead {
  margin: 0;
}

.statistics-exclusion__name {
  font-weight: 600;
}

.statistics-exclusion__meta,
.statistics-exclusion__lead {
  color: var(--ht-ink-muted);
  font-size: var(--ht-text-2);
}

.statistics-exclusion__field {
  display: flex;
  flex-direction: column;
}

.statistics-exclusion__label {
  margin-bottom: var(--ht-space-2);
  font-weight: 600;
}

.statistics-exclusion__field textarea {
  padding: var(--ht-space-2) var(--ht-space-3);
  border: var(--ht-line-width) solid var(--ht-line-strong);
  border-radius: var(--ht-radius-card);
  font: inherit;
  resize: vertical;
}

.statistics-exclusion__actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: var(--ht-space-2);
}
</style>
