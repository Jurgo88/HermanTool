<!-- C-37 (D-92; the admin's row actions). An action at the end of a list
  row: sentence case, an optional icon, a full hit target (NFR-11) but a
  light hand — page-level buttons stay AppButton. A link (`to`), an
  external href (`href`, e.g. tel:) or a button. `primary` is the one
  action that resolves the row; `quiet` sits beside it. -->
<script setup lang="ts">
const props = withDefaults(
  defineProps<{
    to?: string
    href?: string
    tone?: 'quiet' | 'primary' | 'danger'
    icon?: 'phone' | 'arrow' | 'check' | 'print'
    disabled?: boolean
    ariaLabel?: string
  }>(),
  {
    to: undefined,
    href: undefined,
    tone: 'quiet',
    icon: undefined,
    disabled: false,
    ariaLabel: undefined,
  },
)
const emit = defineEmits<{ click: [] }>()

const tag = computed(() => (props.to ? resolveComponent('NuxtLink') : props.href ? 'a' : 'button'))
const paths: Record<NonNullable<typeof props.icon>, string> = {
  phone:
    'M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.5c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z',
  arrow: 'M5 12h14M13 6l6 6-6 6',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  print: 'M6 9V3h12v6M6 18H4v-7h16v7h-2M8 14h8v7H8z',
}
</script>

<template>
  <component
    :is="tag"
    :to="to"
    :href="href"
    :type="!to && !href ? 'button' : undefined"
    :disabled="!to && !href ? disabled : undefined"
    :aria-label="ariaLabel"
    class="row-action"
    :class="`row-action--${tone}`"
    @click="emit('click')"
  >
    <svg
      v-if="icon"
      class="row-action__icon"
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      <path :d="paths[icon]" />
    </svg>
    <slot />
  </component>
</template>

<style scoped>
.row-action {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: var(--ht-space-2);
  min-height: var(--ht-hit-min);
  padding: 0 var(--ht-space-3);
  border: var(--ht-line-width) solid transparent;
  border-radius: var(--ht-radius-card);
  background: transparent;
  font: inherit;
  font-size: var(--ht-text-2);
  font-weight: 600;
  text-decoration: none;
  white-space: nowrap;
  cursor: pointer;
  transition: background-color var(--ht-motion);
}

.row-action--quiet {
  color: var(--ht-brand);
}

.row-action--quiet:hover {
  background: var(--ht-brand-tint);
}

.row-action--primary {
  border-color: var(--ht-brand);
  background: var(--ht-surface);
  color: var(--ht-brand);
}

.row-action--primary:hover {
  background: var(--ht-brand-tint);
}

.row-action--danger {
  color: var(--ht-danger);
}

.row-action--danger:hover {
  background: var(--ht-danger-wash);
}

.row-action:disabled {
  color: var(--ht-ink-muted);
  cursor: not-allowed;
}

.row-action:focus-visible {
  outline: var(--ht-focus-ring-width) solid var(--ht-signal-deep);
  outline-offset: var(--ht-focus-ring-offset);
}

.row-action__icon {
  flex: none;
}
</style>
