<!-- C-20 (D-43, UIF-05, NFR-09, FR-34; docs/design/interface-design-foundation.md
  §5, §6 S-23). The admin app shell's one persistent element: who is
  signed in (attribution is only meaningful if the Operator can see
  themselves), navigation between admin surfaces, an explicit counter
  entry, and logout. Own its own "who am I" fetch rather than take
  displayName as a prop — every page under the admin layout is already
  guaranteed authenticated, so this component owning the concern keeps
  the layout itself trivial.

  Admin: the surfaces used every week sit in the bar, in order of use —
  the day (S-31, the admin's home), daily work (Reservations, Delivery),
  set-up next (catalog, registry), the overview last. Low-frequency tenant surfaces (settings,
  system status) and the Operator's own (PIN, logout) live behind the
  Operator's name, so the bar stays one line on a laptop and the name
  is still the visible attribution. The name button is marked active when
  the current page is one of those, so the Operator always sees where
  they are.

  `surface="counter"` is the same bar on the counter home (S-08): no admin
  links, so the counter stays single-task, but who is signed in, the way
  back to admin, and logout. Every Operator sees it (FR-36, D-16). -->
<script setup lang="ts">
import { sk } from '~/i18n/sk'
import { loginLocation } from '~/utils/operator-redirect'

const props = withDefaults(defineProps<{ surface?: 'admin' | 'counter' }>(), { surface: 'admin' })
const onCounter = computed(() => props.surface === 'counter')

const nuxtApp = useNuxtApp()
const requestFetch = useRequestFetch()
const route = useRoute()

const displayName = ref<string | null>(null)
const reauth = useOperatorReauth()
const loggingOut = ref(false)

// Order of use, not order of build (S-23).
const primaryLinks = [
  // S-31 (D-79): the admin's home; exact match, or it would be active
  // everywhere under /admin.
  { to: '/admin', label: sk.operatorBar.todayLink, exact: true },
  { to: '/admin/reservations', label: sk.operatorBar.reservationsLink },
  { to: '/admin/delivery', label: sk.operatorBar.deliveryLink },
  { to: '/admin/catalog', label: sk.operatorBar.catalogLink },
  { to: '/admin/asset-registry', label: sk.operatorBar.assetRegistryLink },
  { to: '/admin/statistics', label: sk.operatorBar.statisticsLink },
]
const operationsLinks = [
  { to: '/admin/settings', label: sk.operatorBar.settingsLink },
  { to: '/admin/status', label: sk.operatorBar.statusLink },
]
const menuPaths = [...operationsLinks.map((link) => link.to), '/admin/pin']

const menuPathActive = computed(() =>
  menuPaths.some((path) => route.path === path || route.path.startsWith(`${path}/`)),
)

const initials = computed(() =>
  (displayName.value ?? '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word.charAt(0).toUpperCase())
    .join(''),
)

// --- #315: where work is waiting. A hint, not a gate: fetched in the
// browser after the page is up, and a failed fetch simply shows nothing.
interface AdminAttention {
  counter: { pickups: number; returns: number; overdue: number }
  delivery: { unpriced: number; feeToAttest: number; toCall: number }
  systemNeedsAttention: boolean
}

const attention = ref<AdminAttention | null>(null)
const ATTENTION_MIN_INTERVAL_MS = 10_000
let attentionFetchedAt = 0

async function loadAttention(force = false) {
  if (onCounter.value) return
  if (!force && Date.now() - attentionFetchedAt < ATTENTION_MIN_INTERVAL_MS) return
  attentionFetchedAt = Date.now()
  try {
    attention.value = await $fetch<AdminAttention>('/api/admin/attention')
  } catch {
    attention.value = null
  }
}

const counterToday = computed(() =>
  attention.value ? attention.value.counter.pickups + attention.value.counter.returns : 0,
)
const counterOverdue = computed(() => attention.value?.counter.overdue ?? 0)
const deliveryWaiting = computed(() =>
  attention.value
    ? attention.value.delivery.unpriced +
      attention.value.delivery.feeToAttest +
      attention.value.delivery.toCall
    : 0,
)
const systemProblem = computed(() => attention.value?.systemNeedsAttention === true)

function badgeText(count: number): string {
  return count > 9 ? sk.operatorBar.attention.overflow : String(count)
}

function withCounts(label: string, parts: (string | false)[]): string {
  return [label, ...parts.filter((part): part is string => Boolean(part))].join(', ')
}

const counterLinkLabel = computed(() =>
  withCounts(sk.operatorBar.counterLink, [
    counterToday.value > 0 &&
      sk.operatorBar.attention.counterToday.replace('{count}', String(counterToday.value)),
    counterOverdue.value > 0 &&
      sk.operatorBar.attention.counterOverdue.replace('{count}', String(counterOverdue.value)),
  ]),
)

function linkCount(to: string): number {
  return to === '/admin/delivery' ? deliveryWaiting.value : 0
}

function linkLabel(link: { to: string; label: string }): string | undefined {
  const count = linkCount(link.to)
  return count > 0
    ? withCounts(link.label, [sk.operatorBar.attention.waiting.replace('{count}', String(count))])
    : undefined
}

const menuToggleLabel = computed(() =>
  withCounts(
    displayName.value
      ? sk.operatorBar.menuToggleLabel.replace('{name}', displayName.value)
      : sk.operatorBar.menuToggleLabelAnonymous,
    [systemProblem.value && sk.operatorBar.attention.systemProblem],
  ),
)

async function load() {
  try {
    const me = await requestFetch<{ id: string; displayName: string }>('/api/operators/me')
    displayName.value = me.displayName
    // #313: who this page belongs to, should the sign-in end mid-task.
    reauth.state.value.operatorId = me.id
  } catch (err: unknown) {
    const statusCode = (err as { statusCode?: number })?.statusCode
    if (statusCode === 401) {
      await nuxtApp.runWithContext(() => navigateTo(loginLocation(useRoute().fullPath)))
    }
  }
}

async function logout() {
  loggingOut.value = true
  try {
    await $fetch('/api/auth/logout', { method: 'POST' })
  } finally {
    await nuxtApp.runWithContext(() => navigateTo('/login'))
  }
}

// --- The Operator menu: a disclosure, not an ARIA menu — it holds links,
// and links keep their native keyboard behaviour (Tab, Enter). Escape and a
// click or focus outside close it.
const menuId = useId()
const operationsHeadingId = useId()
const menuOpen = ref(false)
const menuRoot = ref<HTMLElement | null>(null)
const menuToggle = ref<HTMLButtonElement | null>(null)

function closeMenu(returnFocus = false) {
  if (!menuOpen.value) return
  menuOpen.value = false
  if (returnFocus) menuToggle.value?.focus()
}

function onDocumentPointerDown(event: PointerEvent) {
  if (menuRoot.value && !menuRoot.value.contains(event.target as Node)) closeMenu()
}

function onDocumentKeyDown(event: KeyboardEvent) {
  if (event.key === 'Escape') closeMenu(true)
}

function onMenuFocusOut(event: FocusEvent) {
  const next = event.relatedTarget as Node | null
  if (next && menuRoot.value && !menuRoot.value.contains(next)) closeMenu()
}

function stopListening() {
  document.removeEventListener('pointerdown', onDocumentPointerDown)
  document.removeEventListener('keydown', onDocumentKeyDown)
}

watch(menuOpen, (open) => {
  if (open) {
    document.addEventListener('pointerdown', onDocumentPointerDown)
    document.addEventListener('keydown', onDocumentKeyDown)
  } else {
    stopListening()
  }
})

// --- Phone: the links scroll sideways in their own row. The current page is
// scrolled into view, and a fade on either edge says there is more.
const nav = ref<HTMLElement | null>(null)
const fadeStart = ref(false)
const fadeEnd = ref(false)

function updateFades() {
  const el = nav.value
  if (!el) return
  fadeStart.value = el.scrollLeft > 1
  fadeEnd.value = el.scrollLeft + el.clientWidth < el.scrollWidth - 1
}

function revealActiveLink() {
  const el = nav.value
  const active = el?.querySelector<HTMLElement>('.operator-bar__link--active')
  if (el && active) {
    const start = active.offsetLeft
    const end = start + active.offsetWidth
    if (start < el.scrollLeft || end > el.scrollLeft + el.clientWidth) {
      el.scrollLeft = start - (el.clientWidth - active.offsetWidth) / 2
    }
  }
  updateFades()
}

watch(
  () => route.fullPath,
  () => {
    closeMenu()
    nextTick(revealActiveLink)
    loadAttention()
  },
)

function onVisibilityChange() {
  if (document.visibilityState === 'visible') loadAttention()
}

// --- Admin: the bar sticks (S-23, #314). Its measured height is published
// as --ht-operator-bar-height so the page can keep focused and scrolled-to
// content clear of it (scroll-padding in the admin layout, WCAG 2.4.11).
const bar = ref<HTMLElement | null>(null)
let barObserver: ResizeObserver | null = null

function publishBarHeight() {
  const el = bar.value
  if (!el) return
  const sticks = getComputedStyle(el).position === 'sticky'
  document.documentElement.style.setProperty(
    '--ht-operator-bar-height',
    `${sticks ? el.offsetHeight : 0}px`,
  )
}

onMounted(() => {
  revealActiveLink()
  window.addEventListener('resize', updateFades, { passive: true })
  if (!onCounter.value) {
    loadAttention(true)
    document.addEventListener('visibilitychange', onVisibilityChange)
  }
  if (!onCounter.value && bar.value) {
    barObserver = new ResizeObserver(publishBarHeight)
    barObserver.observe(bar.value)
    window.addEventListener('resize', publishBarHeight, { passive: true })
  }
})

onBeforeUnmount(() => {
  stopListening()
  window.removeEventListener('resize', updateFades)
  window.removeEventListener('resize', publishBarHeight)
  document.removeEventListener('visibilitychange', onVisibilityChange)
  barObserver?.disconnect()
  document.documentElement.style.removeProperty('--ht-operator-bar-height')
})

await load()
</script>

<template>
  <header ref="bar" class="operator-bar" :class="{ 'operator-bar--counter': onCounter }">
    <div class="operator-bar__top">
      <NuxtLink :to="onCounter ? '/admin/counter' : '/admin'" class="operator-bar__brand">
        <span class="operator-bar__wordmark">{{ sk.operatorBar.brandName }}</span>
        <span class="operator-bar__suffix">{{
          onCounter ? sk.operatorBar.counterSuffix : sk.operatorBar.brandSuffix
        }}</span>
      </NuxtLink>

      <!-- On a wide screen the links sit in this row; on a phone they move to
        a row of their own below, which scrolls sideways. -->
      <nav
        v-if="!onCounter"
        ref="nav"
        class="operator-bar__nav"
        :class="{
          'operator-bar__nav--fade-start': fadeStart,
          'operator-bar__nav--fade-end': fadeEnd,
        }"
        :aria-label="sk.operatorBar.navLabel"
        @scroll.passive="updateFades"
      >
        <NuxtLink
          v-for="link in primaryLinks"
          :key="link.to"
          :to="link.to"
          class="operator-bar__link"
          :active-class="'exact' in link ? '' : 'operator-bar__link--active'"
          exact-active-class="operator-bar__link--active"
          :aria-label="linkLabel(link)"
        >
          {{ link.label }}
          <span v-if="linkCount(link.to) > 0" class="operator-bar__count" aria-hidden="true">{{
            badgeText(linkCount(link.to))
          }}</span>
        </NuxtLink>
      </nav>

      <!-- S-08: unchanged — who, the way back to admin, logout, all visible. -->
      <div v-if="onCounter" class="operator-bar__identity">
        <span v-if="displayName" class="operator-bar__who">
          {{ sk.operatorBar.signedInAs.replace('{name}', displayName) }}
        </span>
        <NuxtLink to="/admin/catalog" class="operator-bar__switch">
          {{ sk.operatorBar.adminLink }}
        </NuxtLink>
        <button type="button" class="operator-bar__logout" :disabled="loggingOut" @click="logout">
          {{ loggingOut ? sk.operatorBar.loggingOut : sk.operatorBar.logoutAction }}
        </button>
      </div>

      <div v-else ref="menuRoot" class="operator-bar__identity" @focusout="onMenuFocusOut">
        <AdminSearchTrigger />
        <NuxtLink to="/admin/counter" class="operator-bar__switch" :aria-label="counterLinkLabel">
          {{ sk.operatorBar.counterLink }}
          <span
            v-if="counterToday > 0"
            class="operator-bar__count operator-bar__count--on-signal"
            aria-hidden="true"
            >{{ badgeText(counterToday) }}</span
          >
          <span
            v-if="counterOverdue > 0"
            class="operator-bar__count operator-bar__count--on-signal operator-bar__count--overdue"
            aria-hidden="true"
            >{{ badgeText(counterOverdue) }}</span
          >
        </NuxtLink>

        <button
          ref="menuToggle"
          type="button"
          class="operator-bar__menu-toggle"
          :class="{ 'operator-bar__menu-toggle--active': menuPathActive }"
          :aria-label="menuToggleLabel"
          :aria-expanded="menuOpen"
          :aria-controls="menuId"
          @click="menuOpen = !menuOpen"
        >
          <span v-if="initials" class="operator-bar__initials" aria-hidden="true"
            >{{ initials
            }}<span v-if="systemProblem" class="operator-bar__dot operator-bar__dot--toggle"
          /></span>
          <span v-if="displayName" class="operator-bar__toggle-name">{{ displayName }}</span>
          <svg
            class="operator-bar__chevron"
            :class="{ 'operator-bar__chevron--open': menuOpen }"
            viewBox="0 0 12 12"
            aria-hidden="true"
            focusable="false"
          >
            <path
              d="M2.5 4.5 6 8l3.5-3.5"
              fill="none"
              stroke="currentColor"
              stroke-width="1.75"
              stroke-linecap="round"
              stroke-linejoin="round"
            />
          </svg>
        </button>

        <div v-show="menuOpen" :id="menuId" class="operator-bar__menu">
          <p v-if="displayName" class="operator-bar__menu-who">
            <span class="operator-bar__menu-caption">{{ sk.operatorBar.signedInCaption }}</span>
            <span class="operator-bar__menu-name">{{ displayName }}</span>
          </p>

          <p
            :id="operationsHeadingId"
            class="operator-bar__menu-caption operator-bar__menu-heading"
          >
            {{ sk.operatorBar.menuOperationsHeading }}
          </p>
          <ul class="operator-bar__menu-list" :aria-labelledby="operationsHeadingId">
            <li v-for="link in operationsLinks" :key="link.to">
              <NuxtLink
                :to="link.to"
                class="operator-bar__menu-link"
                active-class="operator-bar__menu-link--active"
              >
                {{ link.label }}
                <span
                  v-if="link.to === '/admin/status' && systemProblem"
                  class="operator-bar__menu-flag"
                  >{{ sk.operatorBar.attention.systemProblemShort }}</span
                >
              </NuxtLink>
            </li>
          </ul>

          <hr class="operator-bar__menu-divider" />

          <ul class="operator-bar__menu-list">
            <li>
              <NuxtLink
                to="/admin/pin"
                class="operator-bar__menu-link"
                active-class="operator-bar__menu-link--active"
              >
                {{ sk.operatorBar.pinLink }}
              </NuxtLink>
            </li>
            <li>
              <button
                type="button"
                class="operator-bar__menu-link operator-bar__menu-logout"
                :disabled="loggingOut"
                @click="logout"
              >
                {{ loggingOut ? sk.operatorBar.loggingOut : sk.operatorBar.logoutAction }}
              </button>
            </li>
          </ul>
        </div>
      </div>
    </div>
  </header>
</template>

<style scoped>
@media print {
  .operator-bar {
    display: none;
  }
}

/* The Operator's own chrome: the counter's dark ground and yellow signal,
 * so the admin and the counter read as one application. */
.operator-bar {
  background: var(--ht-ink);
  color: var(--ht-paper);
  padding-top: var(--ht-safe-top);
}

/* Admin: navigation and the signed-in Operator stay in reach on long lists
 * (Katalóg, Kusy a štítky). Not on a short viewport (a phone on its side),
 * where two rows of chrome would eat the page. The menu panel and native
 * <dialog>s (top layer) still sit above it. */
@media (min-height: 560px) {
  .operator-bar:not(.operator-bar--counter) {
    position: sticky;
    top: 0;
    z-index: 30;
  }
}

.operator-bar__top {
  max-width: 1200px;
  margin: 0 auto;
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  grid-template-areas: 'brand nav identity';
  align-items: center;
  gap: var(--ht-space-4);
  padding: 0 max(var(--ht-space-4), var(--ht-safe-right)) 0
    max(var(--ht-space-4), var(--ht-safe-left));
  min-height: calc(var(--ht-hit-min) + var(--ht-space-3));
}

.operator-bar__brand {
  grid-area: brand;
  display: inline-flex;
  align-items: baseline;
  gap: var(--ht-space-2);
  color: inherit;
  text-decoration: none;
}

.operator-bar__wordmark {
  font-family: var(--ht-font-condensed);
  font-weight: 700;
  font-size: var(--ht-text-4);
  text-transform: uppercase;
  letter-spacing: 0.04em;
  white-space: nowrap;
}

.operator-bar__suffix {
  font-family: var(--ht-font-condensed);
  font-weight: 600;
  font-size: var(--ht-text-1);
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: var(--ht-signal);
}

.operator-bar__nav {
  grid-area: nav;
  position: relative; /* offsetLeft of the links is measured against it */
  display: flex;
  gap: var(--ht-space-1);
  overflow-x: auto;
  scrollbar-width: none;
}

.operator-bar__nav::-webkit-scrollbar {
  display: none;
}

/* The mask uses alpha only; any opaque token does. */
.operator-bar__nav--fade-end {
  mask-image: linear-gradient(to right, var(--ht-ink) calc(100% - var(--ht-space-6)), transparent);
}

.operator-bar__nav--fade-start {
  mask-image: linear-gradient(to left, var(--ht-ink) calc(100% - var(--ht-space-6)), transparent);
}

.operator-bar__nav--fade-start.operator-bar__nav--fade-end {
  mask-image: linear-gradient(
    to right,
    transparent,
    var(--ht-ink) var(--ht-space-6),
    var(--ht-ink) calc(100% - var(--ht-space-6)),
    transparent
  );
}

.operator-bar__link,
.operator-bar__menu-toggle {
  flex: none;
  display: inline-flex;
  align-items: center;
  min-height: var(--ht-hit-min);
  padding: 0 var(--ht-space-3);
  border: 0;
  border-bottom: 3px solid transparent;
  background: transparent;
  color: var(--ht-line-strong);
  font: inherit;
  font-weight: 600;
  font-size: var(--ht-text-2);
  text-decoration: none;
  white-space: nowrap;
  cursor: pointer;
  transition:
    color var(--ht-motion),
    border-color var(--ht-motion);
}

.operator-bar__link:hover,
.operator-bar__menu-toggle:hover,
.operator-bar__menu-toggle[aria-expanded='true'] {
  color: var(--ht-paper);
}

.operator-bar__link--active,
.operator-bar__menu-toggle--active {
  color: var(--ht-paper);
  border-bottom-color: var(--ht-signal);
}

.operator-bar__identity {
  grid-area: identity;
  position: relative; /* anchors the menu */
  display: flex;
  align-items: center;
  gap: var(--ht-space-2);
  font-size: var(--ht-text-2);
}

.operator-bar__who {
  color: var(--ht-line-strong);
}

.operator-bar__switch {
  display: inline-flex;
  align-items: center;
  min-height: var(--ht-hit-min);
  padding: 0 var(--ht-space-3);
  border-radius: var(--ht-radius-card);
  background: var(--ht-signal);
  color: var(--ht-on-signal);
  font-family: var(--ht-font-condensed);
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  text-decoration: none;
  white-space: nowrap;
}

.operator-bar__logout {
  min-height: var(--ht-hit-min);
  padding: 0 var(--ht-space-2);
  border: 0;
  background: transparent;
  color: var(--ht-line-strong);
  font: inherit;
  cursor: pointer;
}

.operator-bar__logout:hover {
  color: var(--ht-paper);
}

/* --- #315 counts. Derived facts (FR-28): dashed outline, transparent fill,
 * never the solid StateChip treatment (C-08's rule, here on the dark bar). */
.operator-bar__count {
  display: inline-grid;
  place-items: center;
  min-width: var(--ht-space-5);
  height: var(--ht-space-5);
  margin-left: var(--ht-space-2);
  padding: 0 var(--ht-space-1);
  border: 1px dashed var(--ht-line-strong);
  border-radius: var(--ht-radius-pill);
  font-family: var(--ht-font-condensed);
  font-weight: 700;
  font-size: var(--ht-text-1);
  letter-spacing: 0;
  color: var(--ht-paper);
}

.operator-bar__count--on-signal {
  margin-left: var(--ht-space-1);
  border-color: var(--ht-on-signal);
  color: var(--ht-on-signal);
}

.operator-bar__count--on-signal:first-of-type {
  margin-left: var(--ht-space-2);
}

.operator-bar__count--overdue {
  border-width: 2px;
  border-color: var(--ht-derived-overdue);
  color: var(--ht-derived-overdue);
}

/* "Look at Stav systému": the signal is attention, not a derived state. */
.operator-bar__dot {
  width: var(--ht-space-2);
  height: var(--ht-space-2);
  border-radius: var(--ht-radius-pill);
  background: var(--ht-signal);
}

.operator-bar__dot--toggle {
  position: absolute;
  top: calc(var(--ht-space-1) * -1);
  right: calc(var(--ht-space-1) * -1);
  box-shadow: 0 0 0 2px var(--ht-ink);
}

.operator-bar__menu-flag {
  margin-left: auto;
  padding-left: var(--ht-space-3);
  font-family: var(--ht-font-condensed);
  font-weight: 600;
  font-size: var(--ht-text-1);
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--ht-derived-overdue);
}

/* --- Operator menu toggle: initials, the name, a chevron. */
.operator-bar__menu-toggle {
  gap: var(--ht-space-2);
  padding: 0 var(--ht-space-2);
}

.operator-bar__initials {
  position: relative; /* anchors the attention dot */
  display: inline-grid;
  place-items: center;
  width: var(--ht-space-6);
  height: var(--ht-space-6);
  border: 1px solid var(--ht-line-strong);
  border-radius: var(--ht-radius-pill);
  font-family: var(--ht-font-condensed);
  font-weight: 700;
  font-size: var(--ht-text-1);
  letter-spacing: 0.04em;
  color: var(--ht-paper);
}

.operator-bar__chevron {
  width: var(--ht-space-3);
  height: var(--ht-space-3);
  transition: transform var(--ht-motion);
}

.operator-bar__chevron--open {
  transform: rotate(180deg);
}

/* --- The menu panel: a light card off the dark bar. */
.operator-bar__menu {
  position: absolute;
  top: calc(100% + var(--ht-space-1));
  right: 0;
  z-index: 20;
  min-width: calc(var(--ht-space-7) * 5);
  padding: var(--ht-space-2) 0;
  border: 1px solid var(--ht-line);
  border-radius: var(--ht-radius-card);
  background: var(--ht-surface);
  color: var(--ht-ink);
  box-shadow: var(--ht-shadow-dialog);
}

.operator-bar__menu-who {
  display: grid;
  gap: var(--ht-space-1);
  margin: 0 0 var(--ht-space-2);
  padding: var(--ht-space-2) var(--ht-space-4) var(--ht-space-3);
  border-bottom: 1px solid var(--ht-line);
}

.operator-bar__menu-caption {
  font-family: var(--ht-font-condensed);
  font-weight: 600;
  font-size: var(--ht-text-1);
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: var(--ht-ink-muted);
}

.operator-bar__menu-name {
  font-weight: 700;
  font-size: var(--ht-text-3);
}

.operator-bar__menu-heading {
  margin: 0;
  padding: var(--ht-space-1) var(--ht-space-4);
}

.operator-bar__menu-list {
  margin: 0;
  padding: 0;
  list-style: none;
}

.operator-bar__menu-link {
  display: flex;
  align-items: center;
  width: 100%;
  min-height: var(--ht-hit-min);
  padding: 0 var(--ht-space-4);
  border: 0;
  border-left: 3px solid transparent;
  background: transparent;
  color: var(--ht-ink);
  font: inherit;
  font-size: var(--ht-text-3);
  text-align: left;
  text-decoration: none;
  cursor: pointer;
}

.operator-bar__menu-link:hover {
  background: var(--ht-surface-sunk);
}

.operator-bar__menu-link--active {
  border-left-color: var(--ht-signal-deep);
  font-weight: 700;
}

.operator-bar__menu-logout {
  color: var(--ht-ink-muted);
}

.operator-bar__menu-divider {
  margin: var(--ht-space-2) 0;
  border: 0;
  border-top: 1px solid var(--ht-line);
}

.operator-bar a:focus-visible,
.operator-bar button:focus-visible {
  outline: 3px solid var(--ht-signal);
  outline-offset: 2px;
}

/* Yellow on white fails 3:1; the deep signal is the focus ring on light. */
.operator-bar .operator-bar__menu a:focus-visible,
.operator-bar .operator-bar__menu button:focus-visible {
  outline-color: var(--ht-signal-deep);
  outline-offset: -3px;
}

@media (prefers-reduced-motion: reduce) {
  .operator-bar__chevron {
    transition: none;
  }
}

/* Laptop: the name gives way to the initials before the links do. */
@media (max-width: 1099px) {
  .operator-bar__toggle-name {
    display: none;
  }
}

/* Phone: brand, the counter and the menu in the first row, the links in a
 * second, scrollable row. */
@media (max-width: 419px) {
  .operator-bar__suffix {
    display: none;
  }
}

@media (max-width: 899px) {
  .operator-bar__top {
    grid-template-columns: minmax(0, 1fr) auto;
    grid-template-areas:
      'brand identity'
      'nav nav';
    row-gap: 0;
    padding-top: var(--ht-space-1);
  }

  .operator-bar__who {
    display: none;
  }

  .operator-bar__switch {
    padding: 0 var(--ht-space-2);
    font-size: var(--ht-text-2);
  }

  .operator-bar__nav {
    margin: 0 calc(var(--ht-space-4) * -1);
    padding: 0 var(--ht-space-2);
  }

  .operator-bar__link {
    padding: 0 var(--ht-space-2);
  }
}

/* S-08: the counter's tokens are already dark, so the bar takes the
 * StepHeader's ground instead of inverting ink and paper. Brand and the way
 * to admin in the first row; who is signed in and logout in the second, on
 * every width, because on a shared phone the name is the point (FR-34). */
.operator-bar--counter {
  background: var(--ht-surface-sunk);
  color: var(--ht-ink);
  border-bottom: 1px solid var(--ht-line);
}

.operator-bar--counter .operator-bar__top {
  max-width: none;
  grid-template-columns: minmax(0, 1fr) auto;
  grid-template-areas:
    'brand switch'
    'who logout';
  row-gap: 0;
  padding-top: var(--ht-space-2);
}

.operator-bar--counter .operator-bar__identity {
  display: contents;
}

.operator-bar--counter .operator-bar__suffix {
  display: inline;
}

.operator-bar--counter .operator-bar__who {
  grid-area: who;
  display: block;
  color: var(--ht-ink-muted);
}

.operator-bar--counter .operator-bar__switch {
  grid-area: switch;
}

.operator-bar--counter .operator-bar__logout {
  grid-area: logout;
  justify-self: end;
  color: var(--ht-ink-muted);
}

.operator-bar--counter .operator-bar__logout:hover {
  color: var(--ht-ink);
}
</style>
