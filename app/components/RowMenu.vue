<!-- C-39 (D-95; admin review 16 December 2026). The rare actions of a list
  row behind one „⋯“ button, so they do not repeat as text on every row.
  A disclosure, not an ARIA menu: a button with aria-expanded and a short
  list of buttons. Esc or a click outside closes it and focus returns to
  the trigger; the parent does the work on `select`. -->
<script setup lang="ts">
defineProps<{
  label: string
  entries: { key: string; text: string; disabled?: boolean }[]
}>()
const emit = defineEmits<{ select: [key: string] }>()

const open = ref(false)
const root = ref<HTMLElement | null>(null)
const trigger = ref<HTMLButtonElement | null>(null)
const listId = useId()

function close(returnFocus = false) {
  if (!open.value) return
  open.value = false
  if (returnFocus) trigger.value?.focus()
}

function choose(key: string) {
  close(true)
  emit('select', key)
}

function onDocumentClick(event: MouseEvent) {
  if (root.value && !root.value.contains(event.target as Node)) close()
}

watch(open, (isOpen) => {
  if (isOpen) document.addEventListener('click', onDocumentClick)
  else document.removeEventListener('click', onDocumentClick)
})
onBeforeUnmount(() => document.removeEventListener('click', onDocumentClick))
</script>

<template>
  <div ref="root" class="row-menu" @keydown.esc.stop="close(true)">
    <button
      ref="trigger"
      type="button"
      class="row-menu__trigger"
      :aria-label="label"
      :aria-expanded="open ? 'true' : 'false'"
      :aria-controls="listId"
      @click="open = !open"
    >
      <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <circle cx="5" cy="12" r="2.75" />
        <circle cx="12" cy="12" r="2.75" />
        <circle cx="19" cy="12" r="2.75" />
      </svg>
    </button>
    <ul v-show="open" :id="listId" class="row-menu__list">
      <li v-for="entry in entries" :key="entry.key">
        <button
          type="button"
          class="row-menu__entry"
          :disabled="entry.disabled"
          @click="choose(entry.key)"
        >
          {{ entry.text }}
        </button>
      </li>
    </ul>
  </div>
</template>

<style scoped>
.row-menu {
  position: relative;
  display: inline-flex;
}

.row-menu__trigger {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: var(--ht-hit-min);
  height: var(--ht-hit-min);
  border: var(--ht-line-width) solid transparent;
  border-radius: var(--ht-radius-card);
  background: transparent;
  color: var(--ht-ink);
  cursor: pointer;
}

.row-menu__trigger:hover,
.row-menu__trigger[aria-expanded='true'] {
  border-color: var(--ht-line);
  background: var(--ht-surface);
  color: var(--ht-ink);
}

.row-menu__trigger:focus-visible,
.row-menu__entry:focus-visible {
  outline: var(--ht-focus-ring-width) solid var(--ht-signal-deep);
  outline-offset: var(--ht-focus-ring-offset);
}

.row-menu__list {
  position: absolute;
  top: calc(100% + var(--ht-space-1));
  right: 0;
  z-index: 5;
  min-width: max-content;
  margin: 0;
  padding: var(--ht-space-1);
  list-style: none;
  background: var(--ht-surface);
  border: var(--ht-line-width) solid var(--ht-line);
  border-radius: var(--ht-radius-card);
  box-shadow: var(--ht-shadow-raised);
}

.row-menu__entry {
  display: block;
  width: 100%;
  min-height: var(--ht-hit-min);
  padding: 0 var(--ht-space-3);
  border: 0;
  border-radius: var(--ht-radius-plate);
  background: transparent;
  color: var(--ht-ink);
  font: inherit;
  font-size: var(--ht-text-2);
  font-weight: 500;
  text-align: left;
  cursor: pointer;
}

.row-menu__entry:hover {
  background: var(--ht-paper);
}

.row-menu__entry:disabled {
  color: var(--ht-ink-muted);
  cursor: default;
}
</style>
