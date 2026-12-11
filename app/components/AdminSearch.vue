<!-- C-30 (S-23, #318). The admin quick search dialog, rendered once in the
  admin layout. A "Hľadať" button (AdminSearchTrigger, in the bar) or
  Ctrl/⌘+K anywhere on the admin surface opens it, through
  useAdminSearch's shared state. Results come from GET /api/admin/search (server-side,
  Tenant-scoped, FR-33) in three groups — Reservations, Assets (by AssetTag
  code), AssetTypes — and each opens the screen that already shows it
  (S-30, S-13, S-19). ARIA combobox + listbox: arrows move, Enter opens,
  Esc closes (native <dialog>). Read-only; nothing typed is stored. -->
<script setup lang="ts">
import { sk } from '~/i18n/sk'
import { formatDayRange } from '~/utils/format'
import { ALL_STATES, filterToQuery } from '~/utils/reservation-list-filter'

interface ReservationGroupHit {
  reservationGroupId: number
  customerName: string
  customerPhone: string
  firstDay: string
  lastDay: string
  listFrom: string
  listTo: string
  assetTypeNames: string[]
}
interface AssetHit {
  assetId: number
  tagCode: string
  assetTypeName: string
  status: keyof typeof sk.adminAssetRegistry.assetStatus
}
interface AssetTypeHit {
  assetTypeId: number
  name: string
}
interface SearchResult {
  reservationGroups: ReservationGroupHit[]
  assets: AssetHit[]
  assetTypes: AssetTypeHit[]
}

interface Option {
  id: string
  group: 'reservationGroups' | 'assets' | 'assetTypes'
  title: string
  meta: string
  to: string
}

const MIN_LENGTH = 2
const DEBOUNCE_MS = 200

const { open, shortcut } = useAdminSearch()
const q = ref('')
const status = ref<'idle' | 'loading' | 'done' | 'error'>('idle')
const result = ref<SearchResult | null>(null)
const activeIndex = ref(-1)
const input = ref<HTMLInputElement | null>(null)
const listboxId = useId()

const options = computed<Option[]>(() => {
  const r = result.value
  if (!r) return []
  return [
    ...r.reservationGroups.map((g) => ({
      id: `rg-${g.reservationGroupId}`,
      group: 'reservationGroups' as const,
      title: `${g.customerName} · ${sk.operatorBar.search.groupNumber.replace('{id}', String(g.reservationGroupId))}`,
      meta: [formatDayRange(g.firstDay, g.lastDay), g.assetTypeNames.join(', '), g.customerPhone]
        .filter(Boolean)
        .join(' · '),
      to: `/admin/reservations?${new URLSearchParams(
        filterToQuery({
          window: 'custom',
          from: g.listFrom,
          to: g.listTo,
          states: ALL_STATES,
          q: g.customerName,
        }),
      ).toString()}`,
    })),
    ...r.assets.map((a) => ({
      id: `as-${a.assetId}`,
      group: 'assets' as const,
      title: `${a.tagCode} — ${a.assetTypeName}`,
      meta: sk.adminAssetRegistry.assetStatus[a.status] ?? '',
      to: `/admin/counter/assets/${a.assetId}`,
    })),
    ...r.assetTypes.map((t) => ({
      id: `at-${t.assetTypeId}`,
      group: 'assetTypes' as const,
      title: t.name,
      meta: '',
      to: `/admin/catalog?edit=${t.assetTypeId}`,
    })),
  ]
})

const groups = computed(() =>
  (['reservationGroups', 'assets', 'assetTypes'] as const)
    .map((key) => ({ key, items: options.value.filter((o) => o.group === key) }))
    .filter((g) => g.items.length > 0),
)

const activeId = computed(() =>
  activeIndex.value >= 0 ? `${listboxId}-${options.value[activeIndex.value]?.id}` : undefined,
)

let timer: ReturnType<typeof setTimeout> | null = null
let sequence = 0

watch(q, (text) => {
  if (timer) clearTimeout(timer)
  activeIndex.value = -1
  if (text.trim().length < MIN_LENGTH) {
    status.value = 'idle'
    result.value = null
    return
  }
  status.value = 'loading'
  timer = setTimeout(() => runSearch(text.trim()), DEBOUNCE_MS)
})

async function runSearch(text: string) {
  const mine = ++sequence
  try {
    const found = await $fetch<SearchResult>('/api/admin/search', { query: { q: text } })
    if (mine !== sequence) return
    result.value = found
    status.value = 'done'
    activeIndex.value =
      found.reservationGroups.length + found.assets.length + found.assetTypes.length > 0 ? 0 : -1
  } catch {
    if (mine !== sequence) return
    result.value = null
    status.value = 'error'
  }
}

watch(open, (isOpen) => {
  if (isOpen) nextTick(() => input.value?.focus())
})

function reset() {
  open.value = false
  q.value = ''
  result.value = null
  status.value = 'idle'
  activeIndex.value = -1
  sequence++
}

async function go(option: Option | undefined) {
  if (!option) return
  reset()
  await navigateTo(option.to)
}

function onKeydown(event: KeyboardEvent) {
  const count = options.value.length
  if (event.key === 'ArrowDown' && count > 0) {
    event.preventDefault()
    activeIndex.value = (activeIndex.value + 1) % count
  } else if (event.key === 'ArrowUp' && count > 0) {
    event.preventDefault()
    activeIndex.value = (activeIndex.value - 1 + count) % count
  } else if (event.key === 'Enter') {
    event.preventDefault()
    void go(options.value[activeIndex.value])
  }
}

function onGlobalKeydown(event: KeyboardEvent) {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
    event.preventDefault()
    if (open.value) reset()
    else open.value = true
  }
}

onMounted(() => {
  document.addEventListener('keydown', onGlobalKeydown)
  if (/Mac|iPhone|iPad/.test(navigator.platform)) shortcut.value = sk.operatorBar.search.shortcutMac
})
onBeforeUnmount(() => {
  document.removeEventListener('keydown', onGlobalKeydown)
  if (timer) clearTimeout(timer)
})
</script>

<template>
  <AppDialog :open="open" :title-text="sk.operatorBar.search.title" @close="reset">
    <div class="admin-search">
      <label class="admin-search__label" :for="`${listboxId}-input`">
        {{ sk.operatorBar.search.label }}
      </label>
      <input
        :id="`${listboxId}-input`"
        ref="input"
        v-model="q"
        class="admin-search__input"
        type="search"
        role="combobox"
        autocomplete="off"
        :maxlength="100"
        :placeholder="sk.operatorBar.search.placeholder"
        :aria-expanded="options.length > 0"
        :aria-controls="listboxId"
        :aria-activedescendant="activeId"
        aria-autocomplete="list"
        @keydown="onKeydown"
      />

      <p class="admin-search__status" role="status">
        <template v-if="status === 'idle'">{{ sk.operatorBar.search.hint }}</template>
        <template v-else-if="status === 'loading'">{{ sk.operatorBar.search.loading }}</template>
        <template v-else-if="status === 'error'">{{ sk.operatorBar.search.error }}</template>
        <template v-else-if="options.length === 0">{{ sk.operatorBar.search.empty }}</template>
      </p>

      <ul
        v-show="options.length > 0"
        :id="listboxId"
        role="listbox"
        class="admin-search__list"
        :aria-label="sk.operatorBar.search.title"
      >
        <li v-for="group in groups" :key="group.key" role="presentation">
          <p :id="`${listboxId}-${group.key}`" class="admin-search__group" role="presentation">
            {{ sk.operatorBar.search.groups[group.key] }}
          </p>
          <ul
            role="group"
            :aria-labelledby="`${listboxId}-${group.key}`"
            class="admin-search__items"
          >
            <li
              v-for="option in group.items"
              :id="`${listboxId}-${option.id}`"
              :key="option.id"
              role="option"
              class="admin-search__option"
              :class="{ 'admin-search__option--active': options[activeIndex]?.id === option.id }"
              :aria-selected="options[activeIndex]?.id === option.id"
              @mousedown.prevent
              @click="go(option)"
              @mousemove="activeIndex = options.indexOf(option)"
            >
              <span class="admin-search__title">{{ option.title }}</span>
              <span v-if="option.meta" class="admin-search__meta">{{ option.meta }}</span>
            </li>
          </ul>
        </li>
      </ul>
    </div>
  </AppDialog>
</template>

<style scoped>
.admin-search {
  display: grid;
  gap: var(--ht-space-3);
  width: min(calc(var(--ht-space-7) * 10), calc(100vw - var(--ht-space-7)));
}

.admin-search__label {
  font-weight: 700;
  font-size: var(--ht-text-4);
}

.admin-search__input {
  width: 100%;
  min-height: var(--ht-hit-min);
  font-size: var(--ht-text-3);
}

.admin-search__status {
  margin: 0;
  color: var(--ht-ink-muted);
  font-size: var(--ht-text-2);
}

.admin-search__status:empty {
  display: none;
}

.admin-search__list,
.admin-search__items {
  margin: 0;
  padding: 0;
  list-style: none;
}

.admin-search__list {
  max-height: 60vh;
  overflow-y: auto;
}

.admin-search__group {
  margin: var(--ht-space-2) 0 var(--ht-space-1);
  font-family: var(--ht-font-condensed);
  font-weight: 600;
  font-size: var(--ht-text-1);
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: var(--ht-ink-muted);
}

.admin-search__option {
  display: grid;
  gap: var(--ht-space-1);
  min-height: var(--ht-hit-min);
  padding: var(--ht-space-2) var(--ht-space-3);
  border-left: 3px solid transparent;
  border-radius: var(--ht-radius-plate);
  cursor: pointer;
}

.admin-search__option--active {
  border-left-color: var(--ht-signal-deep);
  background: var(--ht-surface-sunk);
}

.admin-search__title {
  font-weight: 600;
}

.admin-search__meta {
  color: var(--ht-ink-muted);
  font-size: var(--ht-text-2);
}
</style>
