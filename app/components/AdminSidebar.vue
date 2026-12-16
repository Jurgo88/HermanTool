<!-- C-31 (S-23, #317). The admin chrome from 1280 px: a sticky left column
  in the counter's dark ground, the same sections as the top bar (C-20,
  which takes over below 1280 px) grouped by purpose, with the counts
  (#315), the quick search (C-30) and the signed-in Operator always in view
  (FR-34). Text only — no icon set — so it does not collapse. Shares its
  links, the Operator, the counts and logout with the bar through
  use-admin-shell, so the two never disagree. -->
<script setup lang="ts">
import { sk } from '~/i18n/sk'

const route = useRoute()
const { displayName, initials } = useOperatorMe()
const { loggingOut, logout } = useOperatorLogout()
const {
  load,
  counterToday,
  counterOverdue,
  systemProblem,
  linkCount,
  linkLabel,
  counterLinkLabel,
} = useAdminAttention()

const byPath = (path: string) =>
  [...ADMIN_PRIMARY_LINKS, ...ADMIN_OPERATIONS_LINKS].find((l) => l.to === path)!

// Purpose groups (S-23): the day's work, what is on offer, the overview,
// the Tenant's set-up.
const groups = [
  {
    id: 'operations',
    heading: sk.operatorBar.sidebar.groups.operations,
    links: ['/admin', '/admin/reservations'].map(byPath),
  },
  {
    id: 'offer',
    heading: sk.operatorBar.sidebar.groups.offer,
    links: ['/admin/naradie'].map(byPath),
  },
  {
    id: 'overview',
    heading: sk.operatorBar.sidebar.groups.overview,
    links: ['/admin/statistics'].map(byPath),
  },
  { id: 'system', heading: sk.operatorBar.sidebar.groups.system, links: ADMIN_OPERATIONS_LINKS },
]

watch(
  () => route.fullPath,
  () => load(),
)
onMounted(() => load(true))
</script>

<template>
  <aside class="admin-sidebar" :aria-label="sk.operatorBar.sidebar.label">
    <NuxtLink to="/admin" class="admin-sidebar__brand">
      <span class="admin-sidebar__wordmark">{{ sk.operatorBar.brandName }}</span>
      <span class="admin-sidebar__suffix">{{ sk.operatorBar.brandSuffix }}</span>
    </NuxtLink>

    <div class="admin-sidebar__actions">
      <NuxtLink to="/admin/counter" class="admin-sidebar__counter" :aria-label="counterLinkLabel">
        <span><span aria-hidden="true">{{ sk.operatorBar.counterGlyph }}</span>
          {{ sk.operatorBar.counterLink }}</span>
        <span class="admin-sidebar__counter-counts" aria-hidden="true">
          <span
            v-if="counterToday > 0"
            class="admin-sidebar__count admin-sidebar__count--on-signal"
            >{{ badgeText(counterToday) }}</span
          >
          <span
            v-if="counterOverdue > 0"
            class="admin-sidebar__count admin-sidebar__count--on-signal admin-sidebar__count--overdue"
            >{{ badgeText(counterOverdue) }}</span
          >
        </span>
      </NuxtLink>
      <AdminSearchTrigger />
    </div>

    <nav class="admin-sidebar__nav" :aria-label="sk.operatorBar.navLabel">
      <section v-for="group in groups" :key="group.id" class="admin-sidebar__group">
        <h2 :id="`admin-sidebar-${group.id}`" class="admin-sidebar__heading">
          {{ group.heading }}
        </h2>
        <ul class="admin-sidebar__list" :aria-labelledby="`admin-sidebar-${group.id}`">
          <li v-for="link in group.links" :key="link.to">
            <NuxtLink
              :to="link.to"
              class="admin-sidebar__link"
              :active-class="link.exact ? '' : 'admin-sidebar__link--active'"
              exact-active-class="admin-sidebar__link--active"
              :aria-label="
                link.to === '/admin/status' && systemProblem
                  ? withCounts(link.label, [sk.operatorBar.attention.systemProblem])
                  : linkLabel(link)
              "
            >
              <span>{{ link.label }}</span>
              <span v-if="linkCount(link.to) > 0" class="admin-sidebar__count" aria-hidden="true">{{
                badgeText(linkCount(link.to))
              }}</span>
              <span
                v-if="link.to === '/admin/status' && systemProblem"
                class="admin-sidebar__flag"
                aria-hidden="true"
                >{{ sk.operatorBar.attention.systemProblemShort }}</span
              >
            </NuxtLink>
          </li>
        </ul>
      </section>
    </nav>

    <footer class="admin-sidebar__operator">
      <p v-if="displayName" class="admin-sidebar__who">
        <span class="admin-sidebar__initials" aria-hidden="true">{{ initials }}</span>
        <span>
          <span class="admin-sidebar__caption">{{ sk.operatorBar.signedInCaption }}</span>
          <span class="admin-sidebar__name">{{ displayName }}</span>
        </span>
      </p>
      <NuxtLink
        :to="ADMIN_PIN_LINK.to"
        class="admin-sidebar__link admin-sidebar__link--quiet"
        active-class="admin-sidebar__link--active"
      >
        {{ ADMIN_PIN_LINK.label }}
      </NuxtLink>
      <button
        type="button"
        class="admin-sidebar__link admin-sidebar__link--quiet"
        :disabled="loggingOut"
        @click="logout"
      >
        {{ loggingOut ? sk.operatorBar.loggingOut : sk.operatorBar.logoutAction }}
      </button>
    </footer>
  </aside>
</template>

<style scoped>
.admin-sidebar {
  position: sticky;
  top: 0;
  display: flex;
  flex-direction: column;
  gap: var(--ht-space-3);
  height: 100vh;
  height: 100dvh;
  overflow-y: auto;
  padding: max(var(--ht-space-4), var(--ht-safe-top)) var(--ht-space-3) var(--ht-space-4);
  /* D-91: light, with the brand marking where the Operator is. */
  background: var(--ht-surface);
  color: var(--ht-ink);
  border-right: var(--ht-line-width) solid var(--ht-line);
}

@media print {
  .admin-sidebar {
    display: none;
  }
}

.admin-sidebar__brand {
  display: inline-flex;
  align-items: baseline;
  gap: var(--ht-space-2);
  padding: 0 var(--ht-space-2);
  color: inherit;
  text-decoration: none;
}

.admin-sidebar__wordmark {
  font-family: var(--ht-font-condensed);
  font-weight: 700;
  font-size: var(--ht-text-4);
  text-transform: uppercase;
  letter-spacing: 0.04em;
}

.admin-sidebar__suffix {
  font-family: var(--ht-font-condensed);
  font-weight: 600;
  font-size: var(--ht-text-1);
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: var(--ht-ink-muted);
}

.admin-sidebar__actions {
  display: grid;
  gap: var(--ht-space-2);
}

.admin-sidebar__counter {
  display: flex;
  align-items: center;
  justify-content: space-between;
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
}

.admin-sidebar__counter-counts {
  display: inline-flex;
  gap: var(--ht-space-1);
}

.admin-sidebar__nav {
  display: grid;
  gap: var(--ht-space-3);
}

.admin-sidebar__heading {
  margin: 0 0 var(--ht-space-1);
  padding: 0 var(--ht-space-2);
  font-family: var(--ht-font-condensed);
  font-weight: 600;
  font-size: var(--ht-text-1);
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: var(--ht-ink-muted);
}

.admin-sidebar__list {
  margin: 0;
  padding: 0;
  list-style: none;
}

.admin-sidebar__link {
  display: flex;
  align-items: center;
  gap: var(--ht-space-2);
  width: 100%;
  min-height: var(--ht-hit-min);
  padding: 0 var(--ht-space-2);
  border: 0;
  border-left: 0;
  border-radius: var(--ht-radius-plate);
  background: transparent;
  color: var(--ht-ink-muted);
  font: inherit;
  font-weight: 600;
  font-size: var(--ht-text-2);
  text-align: left;
  text-decoration: none;
  cursor: pointer;
  transition:
    color var(--ht-motion),
    border-color var(--ht-motion);
}

.admin-sidebar__link:hover {
  color: var(--ht-ink);
  background: var(--ht-surface-sunk);
}

.admin-sidebar__link--active {
  background: var(--ht-brand-tint);
  color: var(--ht-brand);
}

.admin-sidebar__link--quiet {
  font-weight: 400;
}

/* Derived facts (FR-28): dashed outline, never a StateChip (C-08). */
.admin-sidebar__count {
  display: inline-grid;
  place-items: center;
  min-width: var(--ht-space-5);
  height: var(--ht-space-5);
  margin-left: auto;
  padding: 0 var(--ht-space-1);
  border: 1px dashed var(--ht-line-strong);
  border-radius: var(--ht-radius-pill);
  font-family: var(--ht-font-condensed);
  font-weight: 700;
  font-size: var(--ht-text-1);
  color: var(--ht-ink);
}

.admin-sidebar__count--on-signal {
  margin-left: 0;
  border-color: var(--ht-on-signal);
  color: var(--ht-on-signal);
}

.admin-sidebar__count--overdue {
  border-width: 2px;
  border-color: var(--ht-derived-overdue);
  color: var(--ht-derived-overdue);
}

.admin-sidebar__flag {
  margin-left: auto;
  font-family: var(--ht-font-condensed);
  font-weight: 600;
  font-size: var(--ht-text-1);
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--ht-signal);
}

.admin-sidebar__operator {
  display: grid;
  gap: var(--ht-space-1);
  margin-top: auto;
  padding-top: var(--ht-space-2);
  border-top: 1px solid var(--ht-line);
}

.admin-sidebar__who {
  display: flex;
  align-items: center;
  gap: var(--ht-space-2);
  margin: 0 0 var(--ht-space-1);
  padding: 0 var(--ht-space-2);
}

.admin-sidebar__initials {
  display: inline-grid;
  flex: none;
  place-items: center;
  width: var(--ht-space-6);
  height: var(--ht-space-6);
  border: 1px solid var(--ht-line);
  border-radius: var(--ht-radius-pill);
  font-family: var(--ht-font-condensed);
  font-weight: 700;
  font-size: var(--ht-text-1);
}

.admin-sidebar__caption {
  display: block;
  font-family: var(--ht-font-condensed);
  font-size: var(--ht-text-1);
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: var(--ht-ink-muted);
}

.admin-sidebar__name {
  display: block;
  font-weight: 700;
}

.admin-sidebar a:focus-visible,
.admin-sidebar button:focus-visible {
  outline: 3px solid var(--ht-signal);
  outline-offset: 2px;
}

@media (prefers-reduced-motion: reduce) {
  .admin-sidebar__link {
    transition: none;
  }
}
</style>
