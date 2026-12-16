<script setup lang="ts">
// D-88 (#353): Katalóg is now part of Náradie. Old links and bookmarks keep
// working: ?edit=<id> opens the tool's own page, ?tab= the same tab.
const route = useRoute()
const edit = Number(route.query.edit)

await navigateTo(
  route.query.edit !== undefined && Number.isInteger(edit)
    ? `/admin/naradie/${edit}`
    : { path: '/admin/naradie', query: { tab: route.query.tab } },
  { replace: true, redirectCode: 301 },
)
</script>

<template>
  <div />
</template>
