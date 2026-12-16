<!-- C-30 (S-23, #318): the "Hľadať" button that opens the quick search
  dialog (AdminSearch, rendered once in the admin layout). `tone` fits it
  to the dark bar or the light sidebar. -->
<script setup lang="ts">
import { sk } from '~/i18n/sk'

withDefaults(defineProps<{ tone?: 'dark' | 'light' }>(), { tone: 'dark' })
const { show, shortcut } = useAdminSearch()
</script>

<template>
  <button
    type="button"
    class="admin-search-trigger"
    :class="`admin-search-trigger--${tone}`"
    :aria-label="sk.operatorBar.search.triggerLabel.replace('{shortcut}', shortcut)"
    aria-haspopup="dialog"
    @click="show"
  >
    <svg
      class="admin-search-trigger__icon"
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      aria-hidden="true"
    >
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-4-4" />
    </svg>
    <span class="admin-search-trigger__label">{{ sk.operatorBar.search.action }}</span>
    <kbd class="admin-search-trigger__kbd" aria-hidden="true">{{ shortcut }}</kbd>
  </button>
</template>

<style scoped>
.admin-search-trigger {
  display: inline-flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--ht-space-2);
  min-height: var(--ht-hit-min);
  padding: 0 var(--ht-space-3);
  border: 1px solid var(--ht-line-strong);
  border-radius: var(--ht-radius-card);
  background: transparent;
  font: inherit;
  font-size: var(--ht-text-2);
  font-weight: 600;
  white-space: nowrap;
  cursor: pointer;
}

.admin-search-trigger--dark {
  color: var(--ht-paper);
}

.admin-search-trigger--dark:hover {
  border-color: var(--ht-paper);
}

.admin-search-trigger--light {
  color: var(--ht-ink);
  background: var(--ht-surface);
}

.admin-search-trigger--light:hover {
  border-color: var(--ht-ink);
}

.admin-search-trigger__kbd {
  font-family: var(--ht-font-condensed);
  font-size: var(--ht-text-1);
  color: var(--ht-ink-muted);
}

.admin-search-trigger--dark .admin-search-trigger__kbd {
  color: var(--ht-line-strong);
}

.admin-search-trigger:focus-visible {
  outline: 3px solid var(--ht-signal);
  outline-offset: 2px;
}

.admin-search-trigger--light:focus-visible {
  outline-color: var(--ht-signal-deep);
}

/* D-92: the bar is light at every width — the search reads as a field. */
.admin-search-trigger {
  min-width: 11rem;
  color: var(--ht-ink-muted);
  background: var(--ht-paper);
  border-color: var(--ht-line);
  font-weight: 500;
}

.admin-search-trigger__label {
  flex: 1;
  text-align: left;
}

.admin-search-trigger__icon {
  flex: none;
}

@media (max-width: 720px) {
  .admin-search-trigger {
    min-width: 0;
  }

  .admin-search-trigger__label,
  .admin-search-trigger__kbd {
    display: none;
  }
}
</style>
