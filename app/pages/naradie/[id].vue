<script setup lang="ts">
// S-02 AssetType detail (FR-02, FR-03, D-55, D-57, D-58, W1; issue #157).
// A Visitor sees the D-55 content, day rate and deposit with equal weight
// (FR-02), a month calendar of derived levels and the Accessories. One
// click picks a one-day period, a click on a later day its last day (#281).
// Before anything enters the draft, the exact period is checked on the
// server for the principal and every chosen Accessory at the chosen
// quantity. The calendar is advisory
// and D-33's hold at checkout remains the authority. Terms are accepted
// at checkout (D-35), never here.
//
// D-67, D-76 (#288): an AssetType with an hourly rate also rents by the
// hour. "Na hodiny" picks one day, then a start and an end the server lists
// as free; hourly rentals are picked up and paid on site, with no Delivery.
import { sk } from '~/i18n/sk'
import { formatCount, formatMoney, type MonetaryAmountView } from '~/utils/format'
import { nextPickedPeriod } from '~/utils/period-pick'
import type { DraftPeriod } from '~/utils/reservation-draft'
import type { CalendarMonth } from '~/components/AvailabilityCalendar.vue'
import type { CompatibleAssetTypeView } from '~/components/CompatibleAssetTypes.vue'

definePageMeta({ layout: 'public' })

// D-73: online payment is switched off for the pilot.
const onlinePaymentEnabled = useRuntimeConfig().public.onlinePaymentEnabled === true

interface AccessoryView {
  id: number
  name: string
  dayRate: MonetaryAmountView
  depositAmount: MonetaryAmountView
  // D-67: null = this Accessory is rented by the day only.
  hourlyRate: MonetaryAmountView | null
  imageUrl: string | null
}

interface AssetTypeDetailView {
  id: number
  name: string
  description: string
  dayRate: MonetaryAmountView
  // D-65: the day rate when paying online, from the server; null when the
  // Tenant has set no discount.
  onlineDayRate: MonetaryAmountView | null
  depositAmount: MonetaryAmountView
  // D-67 (#288): null = day rental only.
  hourlyRate: MonetaryAmountView | null
  specifications: { label: string; value: string }[]
  includedContents: string
  handlingNotice: string
  imageUrl: string | null
  // D-78: every image, primary first.
  imageUrls: string[]
  accessories: AccessoryView[]
  // D-62: standalone AssetTypes suggested alongside this one.
  compatible: CompatibleAssetTypeView[]
  // D-87: no unit to rent at all — say so and how to reach the shop,
  // instead of a month of "taken" days.
  poolEmpty: boolean
}

const route = useRoute()
const assetTypeId = Number(route.params.id)

// The current month arrives with the page, in parallel with the detail; the
// server picks the month when none is given.
const calendarUrl = `/api/public/asset-types/${assetTypeId}/availability/month`
const [{ data: assetType, error: loadError }, { data: firstMonth }] = await Promise.all([
  useFetch<AssetTypeDetailView>(`/api/public/asset-types/${assetTypeId}`),
  useFetch<CalendarMonth>(calendarUrl),
])
if (loadError.value?.statusCode === 404) {
  throw createError({ statusCode: 404, statusMessage: 'Not found', fatal: true })
}
// D-87: the phone and e-mail for an AssetType that is currently unavailable.
const { data: shopInfo } = await useShopInfo()

const calendar = ref<CalendarMonth | null>(firstMonth.value ?? null)
const calendarStatus = ref<'loading' | 'loaded' | 'error'>(firstMonth.value ? 'loaded' : 'loading')

// Months already seen stay for the life of the page, and the next one is
// fetched ahead, so paging is instant. Advisory only: the period check and
// the checkout hold always ask the server again.
const monthCache = new Map<string, Promise<CalendarMonth>>()
let latestRequest: string | undefined

function fetchMonth(month?: string): Promise<CalendarMonth> {
  if (!month) return $fetch<CalendarMonth>(calendarUrl)
  let pending = monthCache.get(month)
  if (!pending) {
    pending = $fetch<CalendarMonth>(calendarUrl, { query: { month } })
    pending.catch(() => monthCache.delete(month))
    monthCache.set(month, pending)
  }
  return pending
}

function remember(loaded: CalendarMonth) {
  monthCache.set(loaded.month, Promise.resolve(loaded))
  fetchMonth(loaded.nextMonth).catch(() => {})
}

async function loadMonth(month?: string) {
  latestRequest = month
  calendarStatus.value = 'loading'
  try {
    const loaded = await fetchMonth(month)
    if (latestRequest !== month) return
    calendar.value = loaded
    calendarStatus.value = 'loaded'
    remember(loaded)
  } catch {
    if (latestRequest === month) calendarStatus.value = 'error'
  }
}

onMounted(() => {
  if (calendar.value) remember(calendar.value)
  else loadMonth()
})

// Period (#281): the first pick is a one-day rental at once; a later day
// stretches it, an earlier day or a pick after a longer period restarts.
const startDay = ref<string | null>(null)
const endDay = ref<string | null>(null)

// D-67 (#288): "days" or "hours"; hours only for an AssetType with an
// hourly rate. In hours, one day is picked and then a start and an end.
const mode = ref<'days' | 'hours'>('days')
const hourlyOffered = computed(() => assetType.value?.hourlyRate != null)

// D-78: the gallery — the selected image is shown large, the others as
// thumbnails under it.
const selectedImage = ref(0)
const galleryUrls = computed(() => assetType.value?.imageUrls ?? [])
const shownImageUrl = computed(() => galleryUrls.value[selectedImage.value] ?? assetType.value?.imageUrl ?? null)
const startTime = ref<string | null>(null)
const endTime = ref<string | null>(null)

function pick(day: string) {
  added.value = false
  if (mode.value === 'hours') {
    if (startDay.value !== day) {
      startTime.value = null
      endTime.value = null
    }
    startDay.value = day
    endDay.value = day
    return
  }
  const next = nextPickedPeriod({ startDay: startDay.value, endDay: endDay.value }, day)
  startDay.value = next.startDay
  endDay.value = next.endDay
}

function setMode(next: 'days' | 'hours') {
  if (mode.value === next) return
  mode.value = next
  added.value = false
  startDay.value = null
  endDay.value = null
  startTime.value = null
  endTime.value = null
  chosenAccessoryIds.value = []
}

function setTimes(value: { startTime: string | null; endTime: string | null }) {
  added.value = false
  startTime.value = value.startTime
  endTime.value = value.endTime
}

// The period as the server takes it; null until it is complete.
const pickedPeriod = computed<DraftPeriod | null>(() => {
  if (!startDay.value || !endDay.value) return null
  if (mode.value === 'days') return { startDay: startDay.value, endDay: endDay.value }
  if (!startTime.value || !endTime.value) return null
  return { startDay: startDay.value, endDay: endDay.value, startTime: startTime.value, endTime: endTime.value }
})

// D-67: in hours, only Accessories with an hourly rate can come along.
const accessoryOfferedNow = (accessory: AccessoryView) => mode.value === 'days' || accessory.hourlyRate !== null

const quantity = ref(1)
const chosenAccessoryIds = ref<number[]>([])

// The exact period, checked on the server for every AssetType involved.
type RangeStatus = 'idle' | 'checking' | 'ok' | 'unavailable' | 'error'
const rangeStatus = ref<RangeStatus>('idle')
const accessoryFits = ref<Record<number, boolean>>({})

async function minAvailable(id: number, period: DraftPeriod): Promise<number> {
  const result = await $fetch<{ days: { available: number }[] }>(
    `/api/public/asset-types/${id}/availability`,
    {
      query: period,
    },
  )
  return result.days.reduce((min, day) => Math.min(min, day.available), Number.POSITIVE_INFINITY)
}

async function checkRange() {
  const period = pickedPeriod.value
  if (!assetType.value || !period) {
    rangeStatus.value = 'idle'
    return
  }
  rangeStatus.value = 'checking'
  try {
    const [principal, ...accessories] = await Promise.all([
      minAvailable(assetType.value.id, period),
      ...assetType.value.accessories.map((accessory) =>
        accessoryOfferedNow(accessory) ? minAvailable(accessory.id, period) : Promise.resolve(0),
      ),
    ])
    accessoryFits.value = Object.fromEntries(
      assetType.value.accessories.map((accessory, i) => [
        accessory.id,
        accessoryOfferedNow(accessory) && (accessories[i] ?? 0) >= quantity.value,
      ]),
    )
    chosenAccessoryIds.value = chosenAccessoryIds.value.filter((id) => accessoryFits.value[id])
    rangeStatus.value = (principal ?? 0) >= quantity.value ? 'ok' : 'unavailable'
  } catch {
    rangeStatus.value = 'error'
  }
}

watch([pickedPeriod, quantity], checkRange)

// The sum for the picked period, principal and chosen Accessories, from the
// same server quote checkout and Stripe use (#164) — this page counts no
// days and multiplies no rates (D-51).
interface PeriodQuote {
  lines: { days: number; hours?: number; cappedAtDayRate?: boolean }[]
  rentalFeeTotal: MonetaryAmountView
  depositTotal: MonetaryAmountView
}
const periodQuote = ref<PeriodQuote | null>(null)
let quoteRequest = 0

async function loadPeriodQuote() {
  const request = ++quoteRequest
  const period = pickedPeriod.value
  if (!assetType.value || !period || rangeStatus.value !== 'ok') {
    periodQuote.value = null
    return
  }
  const ids = [assetType.value.id, ...chosenAccessoryIds.value]
  try {
    const quote = await $fetch<PeriodQuote>('/api/public/reservation-quote', {
      method: 'POST',
      body: { lines: ids.map((id) => ({ assetTypeId: id, period, quantity: quantity.value })) },
    })
    if (request === quoteRequest) periodQuote.value = quote
  } catch {
    if (request === quoteRequest) periodQuote.value = null
  }
}

watch([rangeStatus, chosenAccessoryIds], loadPeriodQuote, { deep: true })

// The first specifications become figures under the photo; the full list
// stays below.
const highlights = computed(() => assetType.value?.specifications.slice(0, 4) ?? [])
const quantityId = useId()

const periodDays = computed(() => periodQuote.value?.lines[0]?.days ?? null)
// D-67: the started hours of an hourly pick, and whether the day rate caps them.
const periodHours = computed(() => periodQuote.value?.lines[0]?.hours ?? null)
const cappedAtDayRate = computed(() => periodQuote.value?.lines[0]?.cappedAtDayRate === true)

// After adding, the bar offers the next step instead of the same button, so
// a second tap cannot add the same period twice. Any change starts over.
const added = ref(false)
watch([quantity, chosenAccessoryIds], () => (added.value = false), { deep: true })
const { addLine } = useReservationDraft()

function reserve() {
  const period = pickedPeriod.value
  if (!assetType.value || !period || rangeStatus.value !== 'ok') return
  addLine({
    assetTypeId: assetType.value.id,
    assetTypeName: assetType.value.name,
    dayRate: assetType.value.dayRate,
    depositAmount: assetType.value.depositAmount,
    period,
    quantity: quantity.value,
    imageUrl: assetType.value.imageUrl,
  })
  for (const accessory of assetType.value.accessories) {
    if (!chosenAccessoryIds.value.includes(accessory.id)) continue
    addLine({
      assetTypeId: accessory.id,
      assetTypeName: accessory.name,
      dayRate: accessory.dayRate,
      depositAmount: accessory.depositAmount,
      period,
      quantity: quantity.value,
      principalAssetTypeId: assetType.value.id,
      imageUrl: accessory.imageUrl,
    })
  }
  added.value = true
}

// D-62: a CompatibleAssetType goes into the draft as its own line, one
// unit, on exactly the period picked here.
function addCompatible(entry: CompatibleAssetTypeView, period: { startDay: string; endDay: string }) {
  addLine({
    assetTypeId: entry.id,
    assetTypeName: entry.name,
    dayRate: entry.dayRate,
    depositAmount: entry.depositAmount,
    period: { ...period },
    quantity: 1,
    imageUrl: entry.imageUrl,
  })
}

// D-62: a suggested joint period moves the whole selection.
function movePeriod(period: { startDay: string; endDay: string }) {
  added.value = false
  startDay.value = period.startDay
  endDay.value = period.endDay
}

function pickAnother() {
  added.value = false
  startDay.value = null
  endDay.value = null
  startTime.value = null
  endTime.value = null
  chosenAccessoryIds.value = []
}

const hint = computed(() => {
  if (!startDay.value) return mode.value === 'hours' ? sk.assetTypeDetail.pickHourlyDayHint : sk.assetTypeDetail.pickStartHint
  if (mode.value === 'hours' && !pickedPeriod.value) return sk.assetTypeDetail.pickTimeHint
  return null
})
// A one-day period is complete; say how to make it longer.
const oneDayPicked = computed(
  () => mode.value === 'days' && startDay.value !== null && startDay.value === endDay.value,
)
const modeGroupId = useId()
</script>

<template>
  <main class="detail">
    <header class="detail__head">
      <NuxtLink to="/" class="detail__back">{{ sk.assetTypeDetail.backToCatalog }}</NuxtLink>
      <template v-if="assetType">
        <h1 class="detail__title">{{ assetType.name }}</h1>
        <p v-if="assetType.description" class="detail__lead">{{ assetType.description }}</p>
        <!-- FR-02, S-02: the day rate and the cash deposit with equal weight. -->
        <div class="detail__chips">
          <span class="detail__chip detail__chip--rate">
            {{ sk.assetTypeDetail.rateChip.replace('{amount}', formatMoney(assetType.dayRate)) }}
            <template v-if="assetType.onlineDayRate">
              ·
              {{
                sk.assetTypeDetail.onlineRateChip.replace(
                  '{amount}',
                  formatMoney(assetType.onlineDayRate),
                )
              }}
            </template>
          </span>
          <span v-if="assetType.hourlyRate" class="detail__chip detail__chip--rate">
            {{ sk.assetTypeDetail.hourlyRateChip.replace('{amount}', formatMoney(assetType.hourlyRate)) }}
          </span>
          <span class="detail__chip">
            {{ sk.assetTypeDetail.depositChip.replace('{amount}', formatMoney(assetType.depositAmount)) }}
          </span>
        </div>
      </template>
    </header>

    <div class="detail__body">
      <AppAlert v-if="loadError" :message="sk.assetTypeDetail.loadError" />

      <!-- Phone: one column — photo, the reservation card, details, and a bar
        floating at the bottom with the sum and the button. Wide screens: the
        photo and details on the left, the card and the bar on the right.
        .detail__side is only a wrapper on a phone
        (display: contents), so its children take part in the page order. -->
      <div v-else-if="assetType" class="detail__layout">
        <section class="detail__intro">
          <div class="detail__image" :class="{ 'detail__image--empty': !shownImageUrl }">
            <img
              v-if="shownImageUrl"
              :src="shownImageUrl"
              :alt="galleryUrls.length > 1 ? sk.publicCatalog.imageOf.replace('{n}', String(selectedImage + 1)).replace('{total}', String(galleryUrls.length)) : ''"
              width="800"
              height="800"
            />
            <span v-else>{{ sk.publicCatalog.imagePlaceholder }}</span>
          </div>

          <ul v-if="galleryUrls.length > 1" class="detail__thumbs" :aria-label="sk.publicCatalog.galleryLabel">
            <li v-for="(url, index) in galleryUrls" :key="url">
              <button
                type="button"
                class="detail__thumb"
                :aria-pressed="index === selectedImage"
                :aria-label="sk.publicCatalog.showImage.replace('{n}', String(index + 1))"
                @click="selectedImage = index"
              >
                <img :src="url" alt="" width="96" height="96" loading="lazy" />
              </button>
            </li>
          </ul>

          <ul v-if="highlights.length > 0" class="detail__highlights">
            <li v-for="spec in highlights" :key="spec.label">
              <strong>{{ spec.value }}</strong>
              <span>{{ spec.label }}</span>
            </li>
          </ul>

          <p v-if="assetType.handlingNotice" class="detail__notice" role="note">
            {{ assetType.handlingNotice }}
          </p>
        </section>

        <div class="detail__side">
          <!-- D-87: no unit at all is "currently unavailable", never "taken". -->
          <section
            v-if="assetType.poolEmpty"
            class="detail__card"
            aria-labelledby="detail-unavailable-heading"
          >
            <h2 id="detail-unavailable-heading" class="detail__card-heading">
              {{ sk.assetTypeDetail.poolEmptyHeading }}
            </h2>
            <p class="detail__note">{{ sk.assetTypeDetail.poolEmptyText }}</p>
            <dl v-if="shopInfo && (shopInfo.phoneHref || shopInfo.email)" class="detail__contact">
              <template v-if="shopInfo.phone && shopInfo.phoneHref">
                <dt>{{ sk.shopInfo.phoneLabel }}</dt>
                <dd>
                  <a :href="shopInfo.phoneHref">{{ shopInfo.phone }}</a>
                </dd>
              </template>
              <template v-if="shopInfo.email">
                <dt>{{ sk.shopInfo.emailLabel }}</dt>
                <dd>
                  <a :href="`mailto:${shopInfo.email}`">{{ shopInfo.email }}</a>
                </dd>
              </template>
            </dl>
          </section>

          <template v-else>
          <section class="detail__card" aria-labelledby="detail-reserve-heading">
            <h2 id="detail-reserve-heading" class="detail__card-heading">
              {{ sk.assetTypeDetail.reserveHeading }}
            </h2>
            <!-- D-67 (#288): days or hours, only where an hourly rate is set. -->
            <div
              v-if="hourlyOffered"
              class="detail__mode"
              role="group"
              :aria-labelledby="modeGroupId"
            >
              <span :id="modeGroupId" class="detail__mode-label">{{ sk.assetTypeDetail.modeLabel }}</span>
              <button
                type="button"
                class="detail__mode-option"
                :class="{ 'detail__mode-option--chosen': mode === 'days' }"
                :aria-pressed="mode === 'days'"
                @click="setMode('days')"
              >
                {{ sk.assetTypeDetail.modeDays }}
              </button>
              <button
                type="button"
                class="detail__mode-option"
                :class="{ 'detail__mode-option--chosen': mode === 'hours' }"
                :aria-pressed="mode === 'hours'"
                @click="setMode('hours')"
              >
                {{ sk.assetTypeDetail.modeHours }}
              </button>
            </div>
            <AvailabilityCalendar
              :month="calendar"
              :status="calendarStatus"
              :start-day="startDay"
              :end-day="endDay"
              :allow-full-days="mode === 'hours'"
              @pick="pick"
              @navigate="loadMonth"
            />
            <HourlyTimePicker
              v-if="mode === 'hours'"
              :asset-type-id="assetType.id"
              :day="startDay"
              :start-time="startTime"
              :end-time="endTime"
              @change="setTimes"
            />

            <div class="detail__quantity">
              <label :for="quantityId" class="detail__quantity-label">
                {{ sk.assetTypeDetail.quantityLabel }}
              </label>
              <QuantityStepper
                :id="quantityId"
                v-model="quantity"
                :decrease-label="sk.assetTypeDetail.quantityDecrease"
                :increase-label="sk.assetTypeDetail.quantityIncrease"
              />
            </div>

            <fieldset v-if="assetType.accessories.length > 0" class="detail__accessories">
              <legend class="detail__accessories-heading">
                {{ sk.assetTypeDetail.accessoriesHeading }}
              </legend>
              <label
                v-for="accessory in assetType.accessories"
                :key="accessory.id"
                class="detail__accessory"
                :class="{
                  'detail__accessory--chosen': chosenAccessoryIds.includes(accessory.id),
                  'detail__accessory--off': rangeStatus !== 'ok' || !accessoryFits[accessory.id],
                }"
              >
                <input
                  v-model="chosenAccessoryIds"
                  type="checkbox"
                  :value="accessory.id"
                  :disabled="rangeStatus !== 'ok' || !accessoryFits[accessory.id]"
                />
                <span
                  v-if="accessory.imageUrl"
                  class="detail__accessory-thumb"
                  aria-hidden="true"
                >
                  <img :src="accessory.imageUrl" alt="" width="96" height="96" />
                </span>
                <span class="detail__accessory-text">
                  <span class="detail__accessory-name">{{ accessory.name }}</span>
                  <span class="detail__accessory-meta">
                    {{
                      mode === 'hours' && accessory.hourlyRate
                        ? sk.assetTypeDetail.accessoryHourlyPrice.replace(
                            '{amount}',
                            formatMoney(accessory.hourlyRate),
                          )
                        : sk.assetTypeDetail.accessoryPrice.replace(
                            '{amount}',
                            formatMoney(accessory.dayRate),
                          )
                    }}
                    ·
                    {{
                      sk.assetTypeDetail.depositInline.replace(
                        '{amount}',
                        formatMoney(accessory.depositAmount),
                      )
                    }}
                  </span>
                  <small v-if="!accessoryOfferedNow(accessory)" class="detail__reason">
                    {{ sk.assetTypeDetail.accessoryDaysOnly }}
                  </small>
                  <small v-else-if="rangeStatus !== 'ok'" class="detail__reason">
                    {{ sk.assetTypeDetail.accessoryPickPeriodFirst }}
                  </small>
                  <small v-else-if="!accessoryFits[accessory.id]" class="detail__reason">
                    {{ sk.assetTypeDetail.accessoryUnavailable }}
                  </small>
                </span>
              </label>
            </fieldset>
          </section>

          <!-- On a phone this bar floats at the bottom of the screen; it names
            the period and its sum, says what is still missing, and after adding
            offers the next step instead of the same button. -->
          <div class="detail__action" :class="{ 'detail__action--added': added }">
            <template v-if="added">
              <p class="detail__added" role="status">
                <span class="detail__added-mark" aria-hidden="true" />
                {{ sk.assetTypeDetail.addedTitle }}
              </p>
              <div class="detail__added-actions">
                <NuxtLink to="/checkout" class="detail__cta-link">
                  <AppButton class="detail__cta" variant="primary">
                    {{ sk.assetTypeDetail.continueAction }}
                  </AppButton>
                </NuxtLink>
                <AppButton variant="quiet" @click="pickAnother">
                  {{ sk.assetTypeDetail.pickAnotherAction }}
                </AppButton>
              </div>
            </template>

            <template v-else>
              <div class="detail__action-row">
                <div class="detail__summary">
                  <p v-if="hint" class="detail__hint">{{ hint }}</p>
                  <template v-else-if="pickedPeriod">
                    <span class="detail__summary-period">
                      <DayRange
                        :start-day="pickedPeriod.startDay"
                        :end-day="pickedPeriod.endDay"
                        :start-time="pickedPeriod.startTime"
                        :end-time="pickedPeriod.endTime"
                      />
                      <template v-if="periodHours !== null">
                        · {{ formatCount(periodHours, sk.assetTypeDetail.hourCount) }}
                      </template>
                      <template v-else-if="periodDays !== null">
                        · {{ formatCount(periodDays, sk.assetTypeDetail.dayCount) }}
                      </template>
                    </span>
                    <MoneyAmount
                      v-if="periodQuote"
                      class="detail__summary-total"
                      :amount="periodQuote.rentalFeeTotal"
                    />
                  </template>
                </div>
                <AppButton
                  class="detail__cta"
                  variant="primary"
                  :pending="rangeStatus === 'checking'"
                  :disabled="rangeStatus !== 'ok'"
                  @click="reserve"
                >
                  {{ sk.assetTypeDetail.addAction }}
                </AppButton>
              </div>
              <p v-if="oneDayPicked && rangeStatus !== 'checking'" class="detail__hint">
                {{ sk.assetTypeDetail.extendPeriodHint }}
              </p>
              <p v-if="rangeStatus === 'checking'" class="detail__hint" aria-busy="true">
                {{ sk.assetTypeDetail.rangeChecking }}
              </p>
              <AppAlert
                v-else-if="rangeStatus === 'unavailable'"
                variant="warn"
                :message="sk.assetTypeDetail.rangeUnavailable"
              />
              <AppAlert
                v-else-if="rangeStatus === 'error'"
                :message="sk.assetTypeDetail.rangeError"
              />
              <p v-else-if="mode === 'hours'" class="detail__note">
                <template v-if="cappedAtDayRate">{{ sk.assetTypeDetail.cappedAtDayRate }} </template>
                {{ sk.assetTypeDetail.hourlyNote }}
              </p>
              <p v-else class="detail__note">
                {{ onlinePaymentEnabled ? sk.assetTypeDetail.paymentNote : sk.assetTypeDetail.paymentNoteOnSiteOnly }}
              </p>
            </template>
          </div>

          <!-- D-62 suggestions and joint periods are day rentals. -->
          <CompatibleAssetTypes
            v-if="mode === 'days'"
            :asset-type-id="assetType.id"
            :suggestions="assetType.compatible ?? []"
            :start-day="startDay"
            :end-day="endDay"
            :quantity="quantity"
            @add="addCompatible"
            @move-period="movePeriod"
          />
          </template>
        </div>

        <section
          v-if="assetType.specifications.length > 0 || assetType.includedContents"
          class="detail__info"
        >
          <details v-if="assetType.specifications.length > 0" class="detail__more" open>
            <summary>{{ sk.assetTypeDetail.specificationsHeading }}</summary>
            <dl class="detail__specs">
              <template v-for="spec in assetType.specifications" :key="spec.label">
                <dt>{{ spec.label }}</dt>
                <dd>{{ spec.value }}</dd>
              </template>
            </dl>
          </details>
          <details v-if="assetType.includedContents" class="detail__more">
            <summary>{{ sk.assetTypeDetail.includedHeading }}</summary>
            <p>{{ assetType.includedContents }}</p>
          </details>
          <NuxtLink to="/podmienky" class="detail__terms">{{
            sk.assetTypeDetail.termsLink
          }}</NuxtLink>
        </section>
      </div>
    </div>
  </main>
</template>

<style scoped>
.detail {
  width: 100%;
}

.detail__head {
  box-sizing: border-box;
  max-width: 1200px;
  margin: 0 auto;
  padding: var(--ht-space-4) var(--ht-space-4) var(--ht-space-5);
  display: flex;
  flex-direction: column;
  gap: var(--ht-space-2);
}

.detail__back {
  align-self: flex-start;
  color: var(--ht-brand);
  font-weight: 600;
  font-size: var(--ht-text-2);
}

.detail__title {
  margin: 0;
  font-size: var(--ht-text-5);
  line-height: 1.15;
}

.detail__lead {
  margin: 0;
  max-width: 60ch;
  color: var(--ht-ink-muted);
  font-size: var(--ht-text-3);
}

.detail__chips {
  display: flex;
  flex-wrap: wrap;
  gap: var(--ht-space-2);
  margin-top: var(--ht-space-1);
}

.detail__chip {
  display: inline-flex;
  align-items: center;
  min-height: calc(var(--ht-space-6) + var(--ht-space-1));
  padding: 0 var(--ht-space-3);
  border: 1px solid var(--ht-line);
  border-radius: var(--ht-radius-tile);
  background: var(--ht-surface);
  color: var(--ht-ink);
  font-weight: 700;
  font-size: var(--ht-text-3);
}

.detail__chip--rate {
  border-color: var(--ht-brand-tint);
  background: var(--ht-brand-tint);
  color: var(--ht-brand-deep);
}

.detail__body {
  box-sizing: border-box;
  max-width: 1200px;
  margin: 0 auto;
  padding: 0 var(--ht-space-4) var(--ht-space-5);
}

.detail__layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--ht-space-4);
}

/* Phone: the wrapper dissolves and order places the details before the bar,
 * so the bar is the last thing on the page and floats at the bottom. */
.detail__side {
  display: contents;
}

.detail__intro {
  order: 1;
}

.detail__card {
  order: 2;
}

.detail__info {
  order: 3;
}

.detail__action {
  order: 4;
}

/* --- Photo and highlights --- */

.detail__intro {
  display: flex;
  flex-direction: column;
  gap: var(--ht-space-3);
}

.detail__image {
  position: relative;
  aspect-ratio: 4 / 3;
  width: 100%;
  box-sizing: border-box;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: var(--ht-space-5);
  background: var(--ht-surface);
  border-radius: var(--ht-radius-card);
  box-shadow: var(--ht-shadow-card);
}

/* Safari: a percentage height inside an aspect-ratio box is indefinite, so the
 * image falls back to its intrinsic size and stretches. Pin it absolutely. */
.detail__image img {
  position: absolute;
  inset: 0;
  box-sizing: border-box;
  padding: var(--ht-space-5);
  width: 100%;
  height: 100%;
  object-fit: contain;
}

.detail__thumbs {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-wrap: wrap;
  gap: var(--ht-space-2);
}

.detail__thumb {
  display: block;
  width: 4.5rem;
  height: 4.5rem;
  padding: var(--ht-space-1);
  border: var(--ht-line-width) solid var(--ht-line);
  border-radius: var(--ht-radius-plate);
  background: var(--ht-surface);
  cursor: pointer;
}

.detail__thumb img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: contain;
}

.detail__thumb[aria-pressed='true'] {
  border-color: var(--ht-signal-deep);
  outline: 2px solid var(--ht-signal);
}

.detail__thumb:focus-visible {
  outline: var(--ht-focus-ring-width) solid var(--ht-signal-deep);
  outline-offset: var(--ht-focus-ring-offset);
}

.detail__image--empty {
  aspect-ratio: 16 / 9;
  color: var(--ht-ink-muted);
}

.detail__highlights {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--ht-space-2);
}

.detail__highlights li {
  display: flex;
  flex-direction: column;
  gap: var(--ht-space-1);
  padding: var(--ht-space-3) var(--ht-space-4);
  border-radius: var(--ht-radius-card);
  background: var(--ht-surface);
}

.detail__highlights strong {
  color: var(--ht-brand);
  font-size: var(--ht-text-4);
  line-height: 1.2;
}

.detail__highlights span {
  font-size: var(--ht-text-2);
  color: var(--ht-ink-muted);
}

.detail__notice {
  margin: 0;
  padding: var(--ht-space-3) var(--ht-space-4);
  border-radius: var(--ht-radius-card);
  border: 2px solid var(--ht-danger);
  background: var(--ht-surface);
  color: var(--ht-danger);
  font-weight: 600;
}

/* --- Reservation card --- */

.detail__card {
  display: flex;
  flex-direction: column;
  gap: var(--ht-space-4);
  padding: var(--ht-space-5) var(--ht-space-4);
  background: var(--ht-surface);
  border-radius: var(--ht-radius-card);
  box-shadow: var(--ht-shadow-card);
}

.detail__card-heading {
  margin: 0;
  font-size: var(--ht-text-4);
}

.detail__contact {
  display: grid;
  grid-template-columns: auto 1fr;
  gap: var(--ht-space-1) var(--ht-space-3);
  margin: 0;
}

.detail__contact dt {
  color: var(--ht-ink-muted);
}

.detail__contact dd {
  margin: 0;
}

.detail__mode {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--ht-space-2);
}

.detail__mode-label {
  margin-right: var(--ht-space-1);
  font-weight: 600;
}

.detail__mode-option {
  min-height: var(--ht-hit-min);
  padding: 0 var(--ht-space-4);
  border: var(--ht-line-width) solid var(--ht-line);
  border-radius: var(--ht-radius-pill);
  background: var(--ht-surface);
  color: var(--ht-ink);
  font: inherit;
  font-weight: 600;
  cursor: pointer;
  transition:
    background-color var(--ht-motion),
    border-color var(--ht-motion);
}

@media (hover: hover) {
  .detail__mode-option:hover {
    border-color: var(--ht-brand);
  }
}

.detail__mode-option:focus-visible {
  outline: 3px solid var(--ht-signal-deep);
  outline-offset: 2px;
}

.detail__mode-option--chosen {
  border-color: var(--ht-brand);
  background: var(--ht-brand);
  color: var(--ht-on-brand);
}

.detail__quantity {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--ht-space-3);
  padding: var(--ht-space-2) var(--ht-space-2) var(--ht-space-2) var(--ht-space-4);
  border-radius: var(--ht-radius-card);
  background: var(--ht-paper);
}

.detail__quantity-label {
  font-weight: 600;
}

.detail__accessories {
  margin: 0;
  padding: 0;
  border: 0;
  display: flex;
  flex-direction: column;
  gap: var(--ht-space-2);
}

.detail__accessories-heading {
  margin-bottom: var(--ht-space-2);
  padding: 0;
  font-weight: 600;
}

.detail__accessory {
  display: flex;
  align-items: center;
  gap: var(--ht-space-3);
  min-height: var(--ht-hit-min);
  padding: var(--ht-space-3);
  border: 2px solid var(--ht-line);
  border-radius: var(--ht-radius-card);
  cursor: pointer;
  transition:
    background-color var(--ht-motion),
    border-color var(--ht-motion);
}

.detail__accessory input {
  flex: none;
  width: var(--ht-space-5);
  height: var(--ht-space-5);
  margin: 0;
  accent-color: var(--ht-brand);
}

.detail__accessory--chosen {
  border-color: var(--ht-brand-light);
  background: var(--ht-brand-tint);
}

.detail__accessory--off {
  cursor: default;
}

.detail__accessory-thumb {
  flex: none;
  width: var(--ht-space-7);
  height: var(--ht-space-7);
  border-radius: var(--ht-radius-plate);
  background: var(--ht-surface);
  overflow: hidden;
}

.detail__accessory-thumb img {
  display: block;
  min-width: 0;
  min-height: 0;
  width: 100%;
  height: 100%;
  object-fit: contain;
}

.detail__accessory-text {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.detail__accessory-name {
  font-weight: 600;
}

.detail__accessory-meta,
.detail__reason {
  font-size: var(--ht-text-2);
  color: var(--ht-ink-muted);
}

/* --- Details --- */

.detail__info {
  display: flex;
  flex-direction: column;
  gap: var(--ht-space-2);
  padding: var(--ht-space-2) var(--ht-space-4) var(--ht-space-4);
  border-radius: var(--ht-radius-card);
  background: var(--ht-surface);
}

.detail__more + .detail__more {
  border-top: 1px solid var(--ht-line);
}

.detail__more summary {
  display: flex;
  align-items: center;
  justify-content: space-between;
  min-height: calc(var(--ht-hit-min) + var(--ht-space-2));
  font-weight: 600;
  font-size: var(--ht-text-4);
  cursor: pointer;
  list-style: none;
}

.detail__more summary::-webkit-details-marker {
  display: none;
}

/* A drawn chevron: down when closed, up when open. */
.detail__more summary::after {
  content: '';
  width: var(--ht-space-2);
  height: var(--ht-space-2);
  margin-right: var(--ht-space-2);
  border: solid var(--ht-ink-muted);
  border-width: 0 calc(var(--ht-space-1) / 2) calc(var(--ht-space-1) / 2) 0;
  transform: rotate(45deg);
  transition: transform var(--ht-motion);
}

.detail__more[open] summary::after {
  transform: rotate(-135deg);
}

.detail__more > p,
.detail__specs {
  margin: 0 0 var(--ht-space-4);
}

.detail__specs {
  display: grid;
  grid-template-columns: auto 1fr;
  gap: var(--ht-space-2) var(--ht-space-4);
}

.detail__specs dt {
  color: var(--ht-ink-muted);
}

.detail__specs dd {
  margin: 0;
  font-weight: 600;
}

.detail__terms {
  align-self: flex-start;
  color: var(--ht-brand);
  font-weight: 600;
}

/* --- Action bar: a floating card --- */

.detail__action {
  position: sticky;
  bottom: calc(var(--ht-space-3) + var(--ht-safe-bottom));
  z-index: 1;
  display: flex;
  flex-direction: column;
  gap: var(--ht-space-2);
  padding: var(--ht-space-3) var(--ht-space-4);
  background: var(--ht-surface);
  border-radius: var(--ht-radius-card);
  box-shadow: var(--ht-shadow-raised);
}

.detail__action p {
  margin: 0;
}

/* The period and its sum on one line, the button full width under them. */
.detail__action-row {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: var(--ht-space-2);
}

.detail__summary {
  min-width: 0;
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: var(--ht-space-3);
}

.detail__summary-period {
  font-size: var(--ht-text-2);
  color: var(--ht-ink-muted);
}

.detail__summary-total {
  color: var(--ht-brand-deep);
  font-size: var(--ht-text-5);
  line-height: 1.1;
}

.detail__hint,
.detail__note {
  color: var(--ht-ink-muted);
  font-size: var(--ht-text-2);
}

.detail__cta {
  width: 100%;
  height: calc(var(--ht-hit-min) + var(--ht-space-2));
  padding: 0 var(--ht-space-5);
  font-size: var(--ht-text-3);
}

.detail__added {
  display: flex;
  align-items: center;
  gap: var(--ht-space-2);
  color: var(--ht-ok);
  font-weight: 600;
}

/* The next step full width, the way back under it. */
.detail__added-actions {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: var(--ht-space-1);
}

.detail__added-actions .detail__cta {
  width: 100%;
}

/* A drawn check mark in a circle, no icon font. */
.detail__added-mark {
  position: relative;
  flex: none;
  width: var(--ht-space-5);
  height: var(--ht-space-5);
  border-radius: 50%;
  background: var(--ht-ok);
}

.detail__added-mark::after {
  content: '';
  position: absolute;
  left: 34%;
  top: 22%;
  width: 25%;
  height: 45%;
  border: solid var(--ht-on-brand);
  border-width: 0 calc(var(--ht-space-1) / 2) calc(var(--ht-space-1) / 2) 0;
  transform: rotate(45deg);
}

@media (min-width: 900px) {
  .detail__title {
    font-size: var(--ht-text-6);
  }

  .detail__body {
    padding-bottom: var(--ht-space-7);
  }

  .detail__layout {
    grid-template-columns: minmax(0, 7fr) minmax(0, 5fr);
    column-gap: var(--ht-space-6);
    row-gap: var(--ht-space-5);
    align-items: start;
  }

  .detail__intro {
    grid-column: 1;
    grid-row: 1;
  }

  .detail__info {
    grid-column: 1;
    grid-row: 2;
  }

  .detail__side {
    grid-column: 2;
    grid-row: 1 / span 2;
    display: flex;
    flex-direction: column;
    gap: var(--ht-space-3);
    position: sticky;
    top: var(--ht-space-4);
  }

  .detail__highlights {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }

  .detail__card {
    padding: var(--ht-space-5);
  }

  .detail__action {
    position: static;
    padding: var(--ht-space-4) var(--ht-space-5);
    box-shadow: var(--ht-shadow-card);
  }

}
</style>
