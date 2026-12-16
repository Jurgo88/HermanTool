<!-- C-05 (D-43; docs/design/interface-design-foundation.md §5). Admin
  density, sticky header, zebra striping via --ht-surface-sunk. A thin
  styled wrapper around a real <table> (passed as the slot) rather than
  its own markup, so callers keep ordinary <thead>/<tbody> structure —
  this component owns only presentation. -->
<template>
  <div class="app-table-wrap">
    <table class="app-table">
      <slot />
    </table>
  </div>
</template>

<style scoped>
.app-table-wrap {
  overflow-x: auto;
}

.app-table {
  width: 100%;
  border-collapse: collapse;
  font-size: var(--ht-text-2);
}

.app-table :deep(thead) {
  position: sticky;
  top: 0;
  background: var(--ht-surface);
}

.app-table :deep(th) {
  text-align: left;
  padding: var(--ht-space-2) var(--ht-space-3);
  border-bottom: 1px solid var(--ht-table-head-line, var(--ht-line-strong));
  font-family: var(--ht-table-head-font, var(--ht-font-condensed));
  font-weight: var(--ht-table-head-weight, 600);
  text-transform: var(--ht-table-head-case, uppercase);
  letter-spacing: var(--ht-table-head-tracking, 0.06em);
  font-size: var(--ht-text-1);
  color: var(--ht-ink-muted);
}

.app-table :deep(td) {
  padding: var(--ht-table-cell-padding, var(--ht-space-2) var(--ht-space-3));
  border-bottom: 1px solid var(--ht-line);
  vertical-align: middle;
}

/* The stripe and the header's look are tokens: the admin surface (D-92)
 * separates rows by a hairline alone and marks the row under the pointer. */
.app-table :deep(tbody tr:nth-child(even)) {
  background: var(--ht-table-stripe, var(--ht-surface-sunk));
}

.app-table :deep(tbody tr:hover) {
  background: var(--ht-table-hover, inherit);
}
</style>
