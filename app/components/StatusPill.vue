<!-- C-35 (D-91; the admin design of 16 December 2026). A pale-filled pill
  with its own ink, for the admin's status lines and tab counts. The slot
  holds the words (sk.ts), which carry the fact — the colour only repeats it,
  so it is never the sole signal (NFR-11). D-91 records the owner's choice to
  fill derived facts (Overdue `danger`, NoShow `warn`) on the admin's lists,
  where no stored state stands beside them; StateChip (C-07) still marks
  stored states and DerivedBadge (C-08) the derived ones elsewhere. -->
<script setup lang="ts">
withDefaults(
  defineProps<{ tone?: 'ok' | 'info' | 'neutral' | 'warn' | 'danger'; solid?: boolean }>(),
  { tone: 'neutral', solid: false },
)
</script>

<template>
  <span class="status-pill" :class="[`status-pill--${tone}`, { 'status-pill--solid': solid }]">
    <slot />
  </span>
</template>

<style scoped>
.status-pill {
  display: inline-flex;
  align-items: center;
  gap: var(--ht-space-1);
  padding: 2px 10px;
  border-radius: var(--ht-radius-pill);
  font-size: var(--ht-text-1);
  font-weight: 500;
  white-space: nowrap;
}

.status-pill--ok {
  background: var(--ht-ok-wash);
  color: var(--ht-ok);
}

.status-pill--info {
  background: var(--ht-info-wash);
  color: var(--ht-info);
}

.status-pill--neutral {
  background: var(--ht-surface-sunk);
  color: var(--ht-ink-muted);
}

.status-pill--warn {
  background: var(--ht-warn-wash);
  color: var(--ht-warn-ink);
}

.status-pill--danger {
  background: var(--ht-danger-wash);
  color: var(--ht-danger);
}

/* A count on a tab: the full colour, white figures (both clear 4.5:1). */
.status-pill--solid.status-pill--danger {
  background: var(--ht-danger);
  color: var(--ht-on-danger);
}

.status-pill--solid.status-pill--warn {
  background: var(--ht-warn);
  color: var(--ht-on-danger);
}
</style>
