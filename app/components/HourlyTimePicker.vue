<script setup lang="ts">
// S-02 hourly picker (D-67, D-76; #288). For the picked day it asks the
// server which start times are free and, for each, which end times; it
// shows them as chips and computes no time itself (D-51). Advisory: the
// checkout's slot holds decide (D-33).
import { sk } from '~/i18n/sk'
import { formatClockTime, formatMoney, type MonetaryAmountView } from '~/utils/format'

interface IntraDayTimesView {
  offered: boolean
  hourlyRate: MonetaryAmountView | null
  openingHours: { open: string; close: string } | null
  minMinutes: number | null
  starts: { start: string; ends: string[] }[]
}

const props = defineProps<{
  assetTypeId: number
  day: string | null
  startTime: string | null
  endTime: string | null
}>()

const emit = defineEmits<{
  change: [value: { startTime: string | null; endTime: string | null }]
}>()

const times = ref<IntraDayTimesView | null>(null)
const status = ref<'idle' | 'loading' | 'loaded' | 'error'>('idle')
let request = 0

async function load() {
  const current = ++request
  times.value = null
  if (!props.day) {
    status.value = 'idle'
    return
  }
  status.value = 'loading'
  try {
    const loaded = await $fetch<IntraDayTimesView>(
      `/api/public/asset-types/${props.assetTypeId}/intra-day-times`,
      {
        query: { day: props.day },
      },
    )
    if (current !== request) return
    times.value = loaded
    status.value = 'loaded'
  } catch {
    if (current === request) status.value = 'error'
  }
}

watch(() => [props.assetTypeId, props.day], load, { immediate: true })

const ends = computed(
  () => times.value?.starts.find((s) => s.start === props.startTime)?.ends ?? [],
)

function pickStart(start: string) {
  // The shortest end is the natural first choice; the Customer can extend.
  const first = times.value?.starts.find((s) => s.start === start)?.ends[0] ?? null
  emit('change', { startTime: start, endTime: first })
}

function pickEnd(end: string) {
  emit('change', { startTime: props.startTime, endTime: end })
}

// Once the times arrive, a pick the server no longer offers is dropped.
watch(times, (loaded) => {
  if (!loaded || !props.startTime) return
  const start = loaded.starts.find((s) => s.start === props.startTime)
  if (!start) emit('change', { startTime: null, endTime: null })
  else if (props.endTime && !start.ends.includes(props.endTime)) {
    emit('change', { startTime: props.startTime, endTime: start.ends[0] ?? null })
  }
})

const startGroupId = useId()
const endGroupId = useId()
</script>

<template>
  <div class="hourly-picker">
    <p v-if="!day" class="hourly-picker__hint">{{ sk.hourlyPicker.pickDay }}</p>
    <p v-else-if="status === 'loading'" class="hourly-picker__hint" aria-busy="true">
      {{ sk.hourlyPicker.loading }}
    </p>
    <AppAlert v-else-if="status === 'error'" :message="sk.hourlyPicker.loadError" />
    <template v-else-if="times">
      <p v-if="!times.openingHours" class="hourly-picker__hint">{{ sk.hourlyPicker.closed }}</p>
      <p v-else-if="times.starts.length === 0" class="hourly-picker__hint">
        {{ sk.hourlyPicker.noTimes }}
      </p>
      <template v-else>
        <p class="hourly-picker__meta">
          {{
            sk.hourlyPicker.openingHours
              .replace('{open}', formatClockTime(times.openingHours.open))
              .replace('{close}', formatClockTime(times.openingHours.close))
          }}
          <template v-if="times.hourlyRate">
            · {{ sk.hourlyPicker.rate.replace('{amount}', formatMoney(times.hourlyRate)) }}
          </template>
        </p>

        <div class="hourly-picker__group" role="group" :aria-labelledby="startGroupId">
          <span :id="startGroupId" class="hourly-picker__label">{{
            sk.hourlyPicker.startLabel
          }}</span>
          <div class="hourly-picker__chips">
            <button
              v-for="option in times.starts"
              :key="option.start"
              type="button"
              class="hourly-picker__chip"
              :class="{ 'hourly-picker__chip--chosen': option.start === startTime }"
              :aria-pressed="option.start === startTime"
              @click="pickStart(option.start)"
            >
              {{ formatClockTime(option.start) }}
            </button>
          </div>
        </div>

        <div
          v-if="startTime && ends.length > 0"
          class="hourly-picker__group"
          role="group"
          :aria-labelledby="endGroupId"
        >
          <span :id="endGroupId" class="hourly-picker__label">{{ sk.hourlyPicker.endLabel }}</span>
          <div class="hourly-picker__chips">
            <button
              v-for="end in ends"
              :key="end"
              type="button"
              class="hourly-picker__chip"
              :class="{ 'hourly-picker__chip--chosen': end === endTime }"
              :aria-pressed="end === endTime"
              @click="pickEnd(end)"
            >
              {{ formatClockTime(end) }}
            </button>
          </div>
        </div>
        <p class="hourly-picker__note">{{ sk.hourlyPicker.note }}</p>
      </template>
    </template>
  </div>
</template>

<style scoped>
.hourly-picker {
  display: flex;
  flex-direction: column;
  gap: var(--ht-space-3);
}

.hourly-picker__hint,
.hourly-picker__meta,
.hourly-picker__note {
  margin: 0;
  color: var(--ht-ink-muted);
}

.hourly-picker__note {
  font-size: var(--ht-text-2);
}

.hourly-picker__group {
  display: flex;
  flex-direction: column;
  gap: var(--ht-space-2);
}

.hourly-picker__label {
  font-weight: 600;
}

.hourly-picker__chips {
  display: flex;
  flex-wrap: wrap;
  gap: var(--ht-space-2);
}

.hourly-picker__chip {
  min-width: var(--ht-hit-min);
  min-height: var(--ht-hit-min);
  padding: 0 var(--ht-space-3);
  border: var(--ht-line-width) solid var(--ht-line);
  border-radius: var(--ht-radius-tile);
  background: var(--ht-surface);
  color: var(--ht-ink);
  font: inherit;
  font-variant-numeric: tabular-nums;
  cursor: pointer;
  transition:
    background-color var(--ht-motion),
    border-color var(--ht-motion);
}

@media (hover: hover) {
  .hourly-picker__chip:hover {
    border-color: var(--ht-brand);
  }
}

.hourly-picker__chip:focus-visible {
  outline: 3px solid var(--ht-signal-deep);
  outline-offset: 2px;
}

.hourly-picker__chip--chosen {
  border-color: var(--ht-brand);
  background: var(--ht-brand);
  color: var(--ht-on-brand);
}
</style>
