<script setup lang="ts">
// D-88 (#353): Kusy a štítky is now part of Náradie — the units of a tool
// are on its own page. Old links keep working: the "Na nalepenie" tab opens
// the list filtered to tools with units waiting for their label.
const route = useRoute()

await navigateTo(
  { path: '/admin/naradie', query: route.query.tab === 'labels' ? { show: 'toLabel' } : {} },
  { replace: true, redirectCode: 301 },
)
</script>

<template>
  <div />
</template>
