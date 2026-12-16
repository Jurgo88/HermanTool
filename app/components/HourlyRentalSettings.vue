<script setup lang="ts">
// S-27 (D-67, D-76; #287): opening hours, the buffer after an hourly
// Reservation and the shortest one. Times come from the server as "HH:MM"
// and go back as "HH:MM"; the page computes none (D-51).
import { sk } from '~/i18n/sk'
import { getErrorCode } from '~/utils/error-code'

type Weekday = '1' | '2' | '3' | '4' | '5' | '6' | '7'
type DayHours = { open: string; close: string } | null

const props = defineProps<{
  openingHours: Record<Weekday, DayHours> | null
  bufferMinutes: number | null
  minMinutes: number | null
  clockOptions: string[]
}>()

const weekdays: Weekday[] = ['1', '2', '3', '4', '5', '6', '7']
const BUFFER_OPTIONS = [0, 30, 60, 90, 120]
const MIN_OPTIONS = [30, 60, 90, 120, 180, 240]

// A closed day keeps the last hours typed, so re-opening it restores them.
const draft = reactive(
  Object.fromEntries(
    weekdays.map((day) => {
      const hours = props.openingHours?.[day] ?? null
      return [day, { open: hours !== null, from: hours?.open ?? '', to: hours?.close ?? '' }]
    }),
  ) as Record<Weekday, { open: boolean; from: string; to: string }>,
)
const buffer = ref<number | null>(props.bufferMinutes)
const minimum = ref<number | null>(props.minMinutes)
const state = ref<'idle' | 'pending' | 'saved' | 'error'>('idle')
const errorMessage = ref<string | null>(null)

// "HH:MM" strings compare as times; a day must close after it opens.
const dayInvalid = (day: Weekday) => {
  const d = draft[day]
  return d.open && (!d.from || !d.to || d.from >= d.to)
}
const valid = computed(
  () =>
    weekdays.every((day) => !dayInvalid(day)) && buffer.value !== null && minimum.value !== null,
)

async function save() {
  if (!valid.value) return
  state.value = 'pending'
  errorMessage.value = null
  try {
    await $fetch('/api/admin/settings/hourly-rental', {
      method: 'PUT',
      body: {
        openingHours: Object.fromEntries(
          weekdays.map((day) => [
            day,
            draft[day].open ? { open: draft[day].from, close: draft[day].to } : null,
          ]),
        ),
        bufferMinutes: buffer.value,
        minMinutes: minimum.value,
      },
    })
    state.value = 'saved'
  } catch (err) {
    const code = getErrorCode(err)
    errorMessage.value =
      (code ? (sk.errors.operator as Record<string, string>)[code] : undefined) ??
      sk.common.somethingWentWrong
    state.value = 'error'
  }
}

const minutesLabel = (minutes: number) =>
  minutes === 0
    ? sk.adminSettings.hourlyNoBuffer
    : sk.adminSettings.hourlyMinutes.replace('{count}', String(minutes))
</script>

<template>
  <section class="hourly" aria-labelledby="settings-hourly-heading">
    <h2 id="settings-hourly-heading">{{ sk.adminSettings.hourlyHeading }}</h2>
    <p class="hourly__note">{{ sk.adminSettings.hourlyIntro }}</p>
    <form class="hourly__form" @submit.prevent="save">
      <fieldset class="hourly__days">
        <legend>{{ sk.adminSettings.openingHoursLegend }}</legend>
        <p class="hourly__pickup-note">{{ sk.adminSettings.openingHoursPickupNote }}</p>
        <div v-for="(day, index) in weekdays" :key="day" class="hourly__day">
          <label class="hourly__open">
            <input v-model="draft[day].open" type="checkbox" @change="state = 'idle'" />
            <span>{{ sk.adminSettings.weekdayNames[index] }}</span>
          </label>
          <template v-if="draft[day].open">
            <select
              v-model="draft[day].from"
              :aria-label="
                sk.adminSettings.opensAt.replace('{day}', sk.adminSettings.weekdayNames[index]!)
              "
              :aria-invalid="dayInvalid(day) ? 'true' : undefined"
              @change="state = 'idle'"
            >
              <option value="" disabled>{{ sk.adminSettings.pickTime }}</option>
              <option v-for="time in clockOptions" :key="time" :value="time">{{ time }}</option>
            </select>
            <span aria-hidden="true">–</span>
            <select
              v-model="draft[day].to"
              :aria-label="
                sk.adminSettings.closesAt.replace('{day}', sk.adminSettings.weekdayNames[index]!)
              "
              :aria-invalid="dayInvalid(day) ? 'true' : undefined"
              @change="state = 'idle'"
            >
              <option value="" disabled>{{ sk.adminSettings.pickTime }}</option>
              <option v-for="time in clockOptions" :key="time" :value="time">{{ time }}</option>
            </select>
          </template>
          <span v-else class="hourly__closed">{{ sk.adminSettings.closed }}</span>
        </div>
      </fieldset>

      <div class="hourly__pair">
        <label class="hourly__field">
          <span>{{ sk.adminSettings.bufferLabel }}</span>
          <select v-model.number="buffer" @change="state = 'idle'">
            <option v-for="m in BUFFER_OPTIONS" :key="m" :value="m">{{ minutesLabel(m) }}</option>
          </select>
          <small>{{ sk.adminSettings.bufferHint }}</small>
        </label>
        <label class="hourly__field">
          <span>{{ sk.adminSettings.minLabel }}</span>
          <select v-model.number="minimum" @change="state = 'idle'">
            <option v-for="m in MIN_OPTIONS" :key="m" :value="m">{{ minutesLabel(m) }}</option>
          </select>
        </label>
      </div>

      <p v-if="!valid" class="hourly__error" role="alert">{{ sk.adminSettings.hourlyInvalid }}</p>
      <div>
        <AppButton type="submit" :pending="state === 'pending'" :disabled="!valid">
          {{ sk.adminSettings.saveAction }}
        </AppButton>
      </div>
      <p v-if="state === 'saved'" class="hourly__saved" role="status">
        {{ sk.adminSettings.saved }}
      </p>
      <AppAlert v-if="state === 'error'" :message="errorMessage" />
    </form>
  </section>
</template>

<style scoped>
.hourly {
  display: flex;
  flex-direction: column;
  gap: var(--ht-space-3);
  padding: var(--ht-space-4);
  background: var(--ht-surface);
  border: var(--ht-line-width) solid var(--ht-line);
  border-radius: var(--ht-radius-card);
}

.hourly h2 {
  margin: 0;
  font-size: var(--ht-text-4);
}

.hourly__note,
.hourly__pickup-note,
.hourly__closed,
.hourly__field small {
  margin: 0;
  color: var(--ht-ink-muted);
}

.hourly__form {
  display: flex;
  flex-direction: column;
  gap: var(--ht-space-4);
}

.hourly__days {
  display: flex;
  flex-direction: column;
  gap: var(--ht-space-2);
  margin: 0;
  padding: 0;
  border: 0;
}

.hourly__pickup-note {
  margin: 0 0 var(--ht-space-2);
}

.hourly__days legend {
  margin-bottom: var(--ht-space-2);
  font-weight: 600;
}

.hourly__day {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--ht-space-2);
  min-height: var(--ht-hit-min);
}

.hourly__open {
  display: inline-flex;
  align-items: center;
  gap: var(--ht-space-2);
  min-width: 9rem;
  min-height: var(--ht-hit-min);
}

.hourly__day select,
.hourly__field select {
  min-height: var(--ht-hit-min);
}

.hourly__pair {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(14rem, 22rem));
  gap: var(--ht-space-3);
}

.hourly__field {
  display: flex;
  flex-direction: column;
  gap: var(--ht-space-1);
}

.hourly__field > span {
  font-weight: 600;
}

.hourly__error {
  margin: 0;
  color: var(--ht-danger);
}

.hourly__saved {
  margin: 0;
  color: var(--ht-ok);
}
</style>
