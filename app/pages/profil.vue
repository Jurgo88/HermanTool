<script setup lang="ts">
// D-82: the person's own CustomerProfile — details that prefill checkout,
// "Moje rezervácie" (linked ReservationGroups, read-only), Delivery
// addresses, the marketing choice, sign-out and "Zmazať profil". Personal
// data: loaded in the browser, never server-rendered (no-store on the API).
import { sk } from '~/i18n/sk'
import { getErrorCode } from '~/utils/error-code'
import { formatRentalPeriod } from '~/utils/format'

definePageMeta({ layout: 'public', hero: true })
useHead({ title: sk.customerProfile.profile.title })

interface ReservationLine {
  reservationId: number
  assetTypeName: string
  startDay: string
  endDay: string
  startMinute: number | null
  endMinute: number | null
  state: keyof typeof sk.customerAccess.stateLabels
  handedOut: boolean
  returned: boolean
}
interface ReservationGroupView {
  reservationGroupId: number
  lines: ReservationLine[]
}

const route = useRoute()
const { profile, status, load, signOut } = useCustomerProfile()
const groups = ref<ReservationGroupView[]>([])
const linkedCount = computed(() => Number(route.query.pripojene ?? 0))

const t = sk.customerProfile.profile
const errorText = (err: unknown) =>
  (getErrorCode(err) &&
    (sk.errors.customer as Record<string, string>)[getErrorCode(err) as string]) ||
  sk.common.somethingWentWrong

onMounted(async () => {
  await load(true)
  if (status.value !== 'signed-in') {
    await navigateTo('/prihlasenie', { replace: true })
    return
  }
  syncDetails()
  groups.value = await $fetch<ReservationGroupView[]>('/api/customer/reservations').catch(() => [])
})

// --- Moje údaje
const name = ref('')
const phone = ref('')
const detailsState = ref<'idle' | 'pending' | 'saved' | 'error'>('idle')
const detailsError = ref<string | null>(null)

function syncDetails() {
  name.value = profile.value?.name ?? ''
  phone.value = profile.value?.phone ?? ''
}

async function saveDetails() {
  detailsState.value = 'pending'
  detailsError.value = null
  try {
    const saved = await $fetch<{ name: string; phone: string }>('/api/customer/me', {
      method: 'PATCH',
      body: { name: name.value, phone: phone.value },
    })
    if (profile.value) Object.assign(profile.value, saved)
    detailsState.value = 'saved'
  } catch (err) {
    detailsError.value = errorText(err)
    detailsState.value = 'error'
  }
}

// --- Adresy
const editingAddressId = ref<number | 'new' | null>(null)
const addressLabel = ref('')
const addressText = ref('')
const addressPending = ref(false)
const addressError = ref<string | null>(null)

function startAddress(id: number | 'new') {
  const existing = profile.value?.addresses.find((a) => a.id === id)
  addressLabel.value = existing?.label ?? ''
  addressText.value = existing?.address ?? ''
  addressError.value = null
  editingAddressId.value = id
}

async function saveAddress() {
  addressPending.value = true
  addressError.value = null
  try {
    const body = { label: addressLabel.value, address: addressText.value }
    if (editingAddressId.value === 'new') {
      await $fetch('/api/customer/addresses', { method: 'POST', body })
    } else {
      await $fetch(`/api/customer/addresses/${editingAddressId.value}`, { method: 'PATCH', body })
    }
    await load(true)
    editingAddressId.value = null
  } catch (err) {
    addressError.value = errorText(err)
  } finally {
    addressPending.value = false
  }
}

async function removeAddress(id: number) {
  addressError.value = null
  try {
    await $fetch(`/api/customer/addresses/${id}`, { method: 'DELETE' })
    await load(true)
  } catch (err) {
    addressError.value = errorText(err)
  }
}

// --- Ponuky e-mailom (#216 text and version, as at checkout)
const marketingPending = ref(false)
const marketingSaved = ref(false)
const marketingError = ref<string | null>(null)

async function setMarketing(granted: boolean) {
  marketingPending.value = true
  marketingSaved.value = false
  marketingError.value = null
  try {
    const result = await $fetch<{ marketingConsent: boolean }>('/api/customer/marketing-consent', {
      method: 'PUT',
      body: { granted, version: profile.value?.marketingConsentVersion },
    })
    if (profile.value) profile.value.marketingConsent = result.marketingConsent
    marketingSaved.value = true
  } catch (err) {
    marketingError.value = errorText(err)
  } finally {
    marketingPending.value = false
  }
}

// --- Odhlásiť / Zmazať
async function doSignOut() {
  await signOut()
  await navigateTo('/')
}

const showDelete = ref(false)
const deleting = ref(false)
const deleteError = ref<string | null>(null)

async function deleteProfile() {
  deleting.value = true
  deleteError.value = null
  try {
    await $fetch('/api/customer/me', { method: 'DELETE' })
    showDelete.value = false
    await signOut()
    await navigateTo('/')
  } catch (err) {
    deleteError.value = errorText(err)
  } finally {
    deleting.value = false
  }
}

function physicalLabel(line: ReservationLine): string | null {
  if (line.state !== 'confirmed') return null
  if (line.returned) return t.physical.returned
  if (line.handedOut) return t.physical.handedOut
  return t.physical.notYet
}
</script>

<template>
  <main class="profile">
    <PublicHero narrow>
      <h1>{{ t.title }}</h1>
      <p v-if="profile">{{ t.signedInAs.replace('{email}', profile.email) }}</p>
    </PublicHero>

    <div class="profile__body">
      <p v-if="status !== 'signed-in'" class="profile__card">{{ t.loading }}</p>

      <template v-else-if="profile">
        <section class="profile__card" aria-labelledby="profile-details">
          <h2 id="profile-details">{{ t.detailsHeading }}</h2>
          <p class="profile__lead">{{ t.detailsLead }}</p>
          <form class="profile__form" @submit.prevent="saveDetails">
            <AppField :label="t.nameLabel">
              <template #default="slotProps">
                <input :id="slotProps.id" v-model="name" autocomplete="name" maxlength="200" />
              </template>
            </AppField>
            <AppField :label="t.phoneLabel">
              <template #default="slotProps">
                <input
                  :id="slotProps.id"
                  v-model="phone"
                  type="tel"
                  autocomplete="tel"
                  maxlength="40"
                />
              </template>
            </AppField>
            <AppAlert :message="detailsError" audience="customer" />
            <p v-if="detailsState === 'saved'" role="status" class="profile__ok">{{ t.saved }}</p>
            <AppButton type="submit" variant="primary" :pending="detailsState === 'pending'">
              {{ t.saveAction }}
            </AppButton>
          </form>
        </section>

        <section class="profile__card" aria-labelledby="profile-reservations">
          <h2 id="profile-reservations">{{ t.reservationsHeading }}</h2>
          <AppAlert
            v-if="linkedCount > 0"
            variant="ok"
            :message="t.linkedNotice.replace('{count}', String(linkedCount))"
          />
          <p v-if="groups.length === 0" class="profile__lead">{{ t.reservationsEmpty }}</p>
          <ul v-else class="profile__groups">
            <li v-for="group in groups" :key="group.reservationGroupId" class="profile__group">
              <h3>{{ t.groupTitle.replace('{id}', String(group.reservationGroupId)) }}</h3>
              <ul class="profile__lines">
                <li v-for="line in group.lines" :key="line.reservationId" class="profile__line">
                  <span class="profile__line-name">{{ line.assetTypeName }}</span>
                  <span class="profile__line-meta">
                    {{
                      formatRentalPeriod({
                        startDay: line.startDay,
                        endDay: line.endDay,
                        startMinute: line.startMinute ?? undefined,
                        endMinute: line.endMinute ?? undefined,
                      })
                    }}
                  </span>
                  <StateChip
                    :label="sk.customerAccess.stateLabels[line.state]"
                    :tone="line.state"
                  />
                  <!-- The physical side, derived (FR-28): dashed, never a StateChip. -->
                  <span v-if="physicalLabel(line)" class="profile__physical">{{
                    physicalLabel(line)
                  }}</span>
                </li>
              </ul>
            </li>
          </ul>
        </section>

        <section class="profile__card" aria-labelledby="profile-addresses">
          <h2 id="profile-addresses">{{ t.addressesHeading }}</h2>
          <p class="profile__lead">{{ t.addressesLead }}</p>
          <p v-if="profile.addresses.length === 0 && editingAddressId === null">
            {{ t.addressesEmpty }}
          </p>
          <ul class="profile__addresses">
            <li v-for="item in profile.addresses" :key="item.id" class="profile__address">
              <template v-if="editingAddressId !== item.id">
                <span>
                  <strong v-if="item.label">{{ item.label }} · </strong>{{ item.address }}
                </span>
                <span class="profile__address-actions">
                  <AppButton variant="quiet" @click="startAddress(item.id)">{{
                    t.editAction
                  }}</AppButton>
                  <AppButton variant="quiet" @click="removeAddress(item.id)">{{
                    t.removeAction
                  }}</AppButton>
                </span>
              </template>
            </li>
          </ul>
          <form
            v-if="editingAddressId !== null"
            class="profile__form"
            @submit.prevent="saveAddress"
          >
            <AppField :label="t.addressNameLabel">
              <template #default="slotProps">
                <input :id="slotProps.id" v-model="addressLabel" maxlength="60" />
              </template>
            </AppField>
            <AppField :label="t.addressLabel">
              <template #default="slotProps">
                <input
                  :id="slotProps.id"
                  v-model="addressText"
                  autocomplete="street-address"
                  maxlength="300"
                  required
                />
              </template>
            </AppField>
            <div class="profile__row">
              <AppButton type="submit" variant="primary" :pending="addressPending">{{
                t.saveAction
              }}</AppButton>
              <AppButton variant="quiet" @click="editingAddressId = null">{{
                t.cancelAction
              }}</AppButton>
            </div>
          </form>
          <AppAlert :message="addressError" audience="customer" />
          <AppButton
            v-if="editingAddressId === null && profile.addresses.length < 10"
            variant="secondary"
            @click="startAddress('new')"
          >
            {{ t.addAddressAction }}
          </AppButton>
        </section>

        <section class="profile__card" aria-labelledby="profile-marketing">
          <h2 id="profile-marketing">{{ t.marketingHeading }}</h2>
          <label class="profile__check">
            <input
              type="checkbox"
              :checked="profile.marketingConsent"
              :disabled="marketingPending"
              @change="setMarketing(($event.target as HTMLInputElement).checked)"
            />
            {{ sk.checkout.marketingConsentLabel }}
          </label>
          <p v-if="marketingSaved" role="status" class="profile__ok">{{ t.marketingSaved }}</p>
          <AppAlert :message="marketingError" audience="customer" />
        </section>

        <section class="profile__card profile__card--quiet" aria-labelledby="profile-delete">
          <AppButton variant="secondary" @click="doSignOut">{{ t.signOutAction }}</AppButton>
          <h2 id="profile-delete">{{ t.deleteHeading }}</h2>
          <p class="profile__lead">{{ t.deleteLead }}</p>
          <AppAlert :message="deleteError" audience="customer" />
          <AppButton variant="danger" @click="showDelete = true">{{ t.deleteAction }}</AppButton>
        </section>
      </template>
    </div>

    <ConfirmAction
      :open="showDelete"
      :title-text="t.deleteConfirmTitle"
      :body-text="t.deleteConfirmBody"
      :confirm-label="t.deleteAction"
      :pending="deleting"
      @confirm="deleteProfile"
      @close="showDelete = false"
    />
  </main>
</template>

<style scoped>
.profile {
  width: 100%;
}

.profile__body {
  position: relative;
  box-sizing: border-box;
  max-width: 720px;
  margin: calc(var(--ht-hero-overlap) * -1) auto var(--ht-space-6);
  padding: 0 var(--ht-space-4);
  display: grid;
  gap: var(--ht-space-4);
}

.profile__card {
  display: grid;
  gap: var(--ht-space-3);
  padding: var(--ht-space-5) var(--ht-space-4);
  background: var(--ht-surface);
  border-radius: var(--ht-radius-card);
  box-shadow: var(--ht-shadow-card);
  margin: 0;
}

.profile__card--quiet {
  justify-items: start;
}

.profile__card h2 {
  margin: 0;
  font-size: var(--ht-text-4);
}

.profile__lead {
  margin: 0;
  color: var(--ht-ink-muted);
}

.profile__form {
  display: grid;
  gap: var(--ht-space-3);
}

.profile__form > button {
  justify-self: start;
}

.profile__physical {
  display: inline-flex;
  align-items: center;
  padding: 0 var(--ht-space-2);
  border: 1px dashed var(--ht-line-strong);
  border-radius: var(--ht-radius-pill);
  color: var(--ht-ink-muted);
  font-size: var(--ht-text-1);
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.04em;
}

.profile__form :deep(input) {
  width: 100%;
}

.profile__ok {
  margin: 0;
  color: var(--ht-ink-muted);
}

.profile__groups,
.profile__lines,
.profile__addresses {
  margin: 0;
  padding: 0;
  list-style: none;
  display: grid;
  gap: var(--ht-space-3);
}

.profile__group h3 {
  margin: 0 0 var(--ht-space-1);
  font-size: var(--ht-text-3);
}

.profile__line {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--ht-space-1) var(--ht-space-3);
}

.profile__line-name {
  font-weight: 600;
}

.profile__line-meta {
  color: var(--ht-ink-muted);
}

.profile__address {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--ht-space-2);
  padding-bottom: var(--ht-space-2);
  border-bottom: 1px solid var(--ht-line);
}

.profile__address-actions,
.profile__row {
  display: flex;
  flex-wrap: wrap;
  gap: var(--ht-space-2);
}

.profile__check {
  display: flex;
  align-items: center;
  gap: var(--ht-space-2);
  min-height: var(--ht-hit-min);
}
</style>
