<!-- D-43, UIF-05, NFR-09, FR-34; docs/design/interface-design-foundation.md
  §2, §6 (S-23). The Operator admin surface: light, dense, low-frequency
  (NFR-13). Every page reached through this layout is already gated by
  its own requireOperator call server-side (D-25) — OperatorBar (C-20)
  only needs to know who, not whether. ./auth.vue is the sibling layout
  for the one admin-adjacent screen that must render before that's true:
  login (S-18). theme-color (WP-6.1, §9) matches this surface's light
  --ht-paper. -->
<script setup lang="ts">
// Admin belongs to the Operator's application (NFR-12) — installing from here
// should land on the counter (S-08), not in the Visitor's catalogue — but it
// is a light surface, so it paints the public chrome. The second argument is
// exactly that split.
usePwaHead('operator', 'public')
</script>

<template>
  <div class="admin-surface" data-surface="admin">
    <!-- S-23: the top bar below 1280 px, the sidebar (C-31, #317) from 1280 px.
      The bar comes first: it loads the signed-in Operator the sidebar shows. -->
    <OperatorBar />
    <AdminSidebar class="admin-surface__sidebar" />
    <div class="admin-surface__main">
      <slot />
    </div>
    <OperatorReauthDialog />
    <AdminSearch />
  </div>
</template>

<style scoped>
.admin-surface {
  min-height: 100vh;
  min-height: 100dvh;
  /* Keep the last content clear of the home indicator (viewport-fit=cover). */
  padding-bottom: var(--ht-safe-bottom);
}

.admin-surface__sidebar {
  display: none;
}

@media (min-width: 1280px) {
  .admin-surface {
    display: grid;
    grid-template-columns: var(--ht-admin-sidebar-width) minmax(0, 1fr);
    grid-template-areas: 'sidebar main';
    align-items: start;
  }

  .admin-surface__sidebar {
    display: flex;
    grid-area: sidebar;
  }

  .admin-surface__main {
    grid-area: main;
    min-width: 0;
  }
}

@media print {
  .admin-surface {
    display: block;
  }
}
</style>

<style>
/* S-23, #314: keep a focused or scrolled-to element clear of the sticky
 * OperatorBar (WCAG 2.4.11). The height is 0 when the bar does not stick. */
html:has(.admin-surface) {
  scroll-padding-top: calc(var(--ht-operator-bar-height) + var(--ht-space-2));
}
</style>
