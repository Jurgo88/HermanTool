<script setup lang="ts">
// D-90 (#356): Dovoz a odvoz is now the Dovozy tab of Rezervácie. Old links
// and bookmarks keep working.
await navigateTo(
  { path: '/admin/reservations', query: { tab: 'deliveries' } },
  { replace: true, redirectCode: 301 },
)
</script>

<template>
  <div />
</template>
