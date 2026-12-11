<script setup lang="ts">
// S-03 Checkout (W1/W2, FR-06, FR-09, FR-21, D-07, D-14, D-26, D-35).
// One page, one button: the tools, the Customer's details and the payment
// with the terms. "Zaplatiť" then runs the three server steps in order —
// POST /api/reservations/checkout (ReservationGroup + Reservations +
// Customer, D-14), POST /api/reservations/:groupId/accept-terms (D-35),
// POST /api/payments/checkout-session — and leaves for Stripe's hosted
// page (NFR-05: this app never touches card data). W1's order holds: the
// terms are shown and accepted before payment begins.
//
// The ReservationGroup is created only on that click, so a Visitor who
// looks and leaves holds nothing. If a later step fails, the group is kept
// and a retry continues from the step that failed; changing the tools or
// the details starts a new one (the old Pending hold expires on its own,
// FR-08).
import { sk } from '~/i18n/sk'
import { formatCount, formatMoney, formatTime } from '~/utils/format'
import { isHourlyPeriod, orderForDisplay, toCheckoutLines, toQuoteLines } from '~/utils/reservation-draft'
import { getErrorCode } from '~/utils/error-code'
import { MARKETING_CONSENT_TEXT_VERSION } from '#shared/marketing-consent'
import type {
  DeliveryOfferView,
  DeliveryQuoteView,
  DeliveryRequestView,
} from '~/components/DeliveryCollectionChoice.vue'

definePageMeta({ layout: 'public', hero: true })

// D-35: the version of the text on /podmienky, recorded with the
// acceptance. Still the owner's draft awaiting legal review (OQ #1), so
// the page keeps its draft marker and check:no-draft-copy keeps failing.
const TERMS_VERSION = sk.draft.terms.version

const { lines: draftLines, restored, pendingGroupId, finishCheckout, removeLine } = useReservationDraft()
const displayLines = computed(() => orderForDisplay(draftLines.value))

const customerName = ref('')
const customerEmail = ref('')
const customerPhone = ref('')
const termsAccepted = ref(false)
// #216: unticked by default; sent with the version of the text shown.
const marketingConsent = ref(false)
// D-65: how the rental fee is paid.
// D-73: online payment is offered only while the switch is on; the
// server refuses it otherwise.
const onlinePaymentEnabled = useRuntimeConfig().public.onlinePaymentEnabled === true
const paymentMethod = ref<'online' | 'on_site'>(onlinePaymentEnabled ? 'online' : 'on_site')
const onSiteSent = ref(false)

interface Money {
  amount: number
  currency: string
}

interface ReservationQuote {
  lines: {
    days: number
    // D-67 (#288): an hourly line's started hours.
    hours?: number
    rentalFee: Money
    deposit: Money
    startsInPast?: boolean
  }[]
  // On site, undiscounted; online less the Tenant's discount (D-65). Both
  // come from the server — this page subtracts nothing.
  rentalFeeTotal: Money
  onlineRentalFeeTotal: Money
  onlineDiscount: Money
  depositTotal: Money
  // D-66: in-zone Delivery/Collection fees and the totals with them.
  deliveryFeeTotal?: Money
  // D-74: the service's road km, the matched address, or why it has no price.
  delivery?: DeliveryQuoteView
  onlineTotal?: Money
  onSiteTotal?: Money
}

// #164: the fee and the deposit come from the server — the same
// computation Stripe's amount uses — so this page does no date arithmetic
// (D-51) and cannot show a different total from the one charged.
const quote = ref<ReservationQuote | null>(null)
const quoteStatus = ref<'idle' | 'loading' | 'loaded' | 'error'>('idle')

// D-66, D-74: Delivery and Collection, one service. Offered only when the
// server says so; once the address is in, the quote prices it.
const deliveryOffer = ref<DeliveryOfferView>({
  offered: false,
  mapPricing: false,
  perKmRate: null,
  flatFee: null,
  maxDistanceKm: null,
  originAddress: null,
  originPosition: null,
  deliveryTimes: [],
})
const deliveryRequests = ref<DeliveryRequestView[]>([])
// D-76 (#288): hourly rentals are picked up and paid on site — with one in
// the draft, Delivery is not offered and online payment is not either.
const anyHourly = computed(() => draftLines.value.some((line) => isHourlyPeriod(line.period)))
watch(
  anyHourly,
  (hourly) => {
    if (!hourly) return
    deliveryRequests.value = []
    paymentMethod.value = 'on_site'
  },
  { immediate: true },
)
const completeDeliveryRequests = computed(() =>
  deliveryRequests.value.filter((r) => r.address.trim() !== ''),
)
const deliveryIncomplete = computed(
  () => completeDeliveryRequests.value.length !== deliveryRequests.value.length,
)
// D-75: each leg needs its requested time before the reservation is sent.
const deliveryTimeMissing = computed(() =>
  deliveryRequests.value.some((r) => r.requestedTime === null),
)
// D-74: an address the map could not price must be changed, or turned
// into a call-me request, before the reservation can be sent.
const deliveryUnpriced = computed(
  () =>
    completeDeliveryRequests.value.length > 0 &&
    !completeDeliveryRequests.value[0]!.outsideZone &&
    !!quote.value?.delivery?.problem,
)
// The payment is step 4 when Delivery is offered as step 3.
const paymentStep = computed(() => (deliveryOffer.value.offered ? 4 : 3))
const anyOutsideZone = computed(() => deliveryRequests.value.some((r) => r.outsideZone))

onMounted(async () => {
  try {
    deliveryOffer.value = await $fetch<DeliveryOfferView>('/api/public/delivery-zone')
  } catch {
    // Not offered when the zone cannot be read; a pickup still works.
  }
})

// D-82: a signed-in CustomerProfile fills the details the person has not
// typed yet; anyone else is offered the sign-in. Guest checkout unchanged.
const {
  profile: customerProfile,
  status: customerStatus,
  load: loadCustomerProfile,
} = useCustomerProfile()
const prefilledFromProfile = ref(false)
onMounted(async () => {
  await loadCustomerProfile()
  const p = customerProfile.value
  if (!p) return
  const fill = (field: Ref<string>, value: string) => {
    if (field.value || !value) return false
    field.value = value
    return true
  }
  const filled = [
    fill(customerName, p.name),
    fill(customerEmail, p.email),
    fill(customerPhone, p.phone),
  ]
  prefilledFromProfile.value = filled.some(Boolean)
})

async function loadQuote() {
  if (draftLines.value.length === 0) {
    quote.value = null
    quoteStatus.value = 'idle'
    return
  }
  quoteStatus.value = 'loading'
  try {
    quote.value = await $fetch<ReservationQuote>('/api/public/reservation-quote', {
      method: 'POST',
      body: { lines: toQuoteLines(draftLines.value), deliveries: completeDeliveryRequests.value },
    })
    quoteStatus.value = 'loaded'
  } catch {
    quote.value = null
    quoteStatus.value = 'error'
  }
}

watch(draftLines, loadQuote, { immediate: true, deep: true })
// D-74: the price depends on the address and on call-me only. Changing the
// requested time (D-75) must not ask the map again (each price costs
// Mapy.com credits).
const deliveryPriceKey = computed(() =>
  completeDeliveryRequests.value
    .map((r) => `${r.leg}|${r.outsideZone}|${r.address.trim()}`)
    .join(';'),
)
watch(deliveryPriceKey, loadQuote)

// #190: a group this browser left unpaid. Still payable: offer to finish it
// (paying here instead would hold the same tools twice). Paid: the draft is
// done. Expired or unknown: forget it and keep the draft.
const unpaidHoldUntil = ref<string | null>(null)

async function checkPendingGroup() {
  const id = pendingGroupId.value
  if (id === null) return
  try {
    const status = await $fetch<{ state: 'payable' | 'paid' | 'expired'; holdUntil: string | null }>(
      `/api/reservations/${id}/payment-status`,
    )
    if (status.state === 'payable') unpaidHoldUntil.value = status.holdUntil
    else if (status.state === 'paid') finishCheckout()
    else pendingGroupId.value = null
  } catch {
    pendingGroupId.value = null
  }
}

watch(restored, (isRestored) => isRestored && checkPendingGroup(), { immediate: true })

const anyLineInPast = computed(() => quote.value?.lines.some((line) => line.startsInPast) ?? false)

// --- Validation: shown at the field, after the first attempt to pay ---

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const attempted = ref(false)

// A quiet confirmation once a field holds something of the right shape. It
// blocks nothing: the errors above and the server decide.
const fieldValid = computed(() => ({
  name: customerName.value.trim().length >= 2,
  email: EMAIL_PATTERN.test(customerEmail.value.trim()),
  phone: customerPhone.value.replace(/\D/g, '').length >= 6,
}))

const fieldErrors = computed(() => {
  if (!attempted.value) return { name: null, email: null, phone: null, terms: null }
  const email = customerEmail.value.trim()
  return {
    name: customerName.value.trim() ? null : sk.checkout.nameRequired,
    email: !email ? sk.checkout.emailRequired : EMAIL_PATTERN.test(email) ? null : sk.checkout.emailInvalid,
    phone: customerPhone.value.trim() ? null : sk.checkout.phoneRequired,
    terms: termsAccepted.value ? null : sk.checkout.termsAcceptRequired,
  }
})

const nameInput = ref<HTMLInputElement | null>(null)
const emailInput = ref<HTMLInputElement | null>(null)
const phoneInput = ref<HTMLInputElement | null>(null)
const termsInput = ref<HTMLInputElement | null>(null)

function focusFirstInvalid(): boolean {
  const errors = fieldErrors.value
  const first = errors.name
    ? nameInput.value
    : errors.email
      ? emailInput.value
      : errors.phone
        ? phoneInput.value
        : errors.terms
          ? termsInput.value
          : null
  first?.focus()
  return first !== null
}

// --- Payment ---

const error = ref<string | null>(null)
const paying = ref(false)
const reservationGroupId = ref<number | null>(null)

watch([draftLines, customerName, customerEmail, customerPhone, paymentMethod, deliveryRequests], () => {
  if (!paying.value) reservationGroupId.value = null
}, { deep: true })

const payLabel = computed(() => {
  if (paymentMethod.value === 'on_site') return sk.checkout.reserveOnSiteAction
  return quote.value
    ? sk.checkout.payAction.replace(
        '{amount}',
        formatMoney(quote.value.onlineTotal ?? quote.value.onlineRentalFeeTotal),
      )
    : sk.checkout.payActionNoAmount
})

const dueNow = computed(() =>
  quote.value
    ? paymentMethod.value === 'online'
      ? (quote.value.onlineTotal ?? quote.value.onlineRentalFeeTotal)
      : (quote.value.onSiteTotal ?? quote.value.rentalFeeTotal)
    : null,
)

// Customer register only (UI-D-08): a known code gets its own sentence,
// anything else a status-based fallback; server text is never shown.
function messageFor(err: unknown): string {
  const code = getErrorCode(err)
  if (code === 'OnSitePaymentLimitReachedError' && !onlinePaymentEnabled) return sk.checkout.onSiteLimitContactUs
  // D-67, D-76 (#288): which rule an hourly line broke travels as data.
  if (code === 'IntraDayPeriodNotBookableError') {
    const data = (err as { data?: { reason?: string; data?: { reason?: string } } })?.data
    const reason = data?.data?.reason ?? data?.reason
    return (reason && (sk.checkout.hourlyNotBookable as Record<string, string>)[reason]) ?? sk.checkout.hourlyNotBookable.default
  }
  const customerMessage = code ? (sk.errors.customer as Record<string, string>)[code] : undefined
  if (customerMessage) return customerMessage
  const statusCode = (err as { statusCode?: number })?.statusCode
  if (statusCode === 502) return sk.checkout.paymentProviderError
  if (statusCode === 409) return sk.checkout.conflictError
  return sk.common.somethingWentWrong
}

async function pay() {
  error.value = null
  attempted.value = true
  if (focusFirstInvalid()) return
  if (quoteStatus.value !== 'loaded') return
  if (anyLineInPast.value) {
    error.value = sk.checkout.linesInPastError
    return
  }
  if (deliveryIncomplete.value) {
    error.value = sk.deliveryChoice.incompleteError
    return
  }
  if (deliveryTimeMissing.value) {
    error.value = sk.deliveryChoice.timeIncompleteError
    return
  }
  if (deliveryUnpriced.value) {
    error.value = sk.deliveryChoice.unpricedError
    return
  }

  paying.value = true
  try {
    if (reservationGroupId.value === null) {
      const result = await $fetch<{ reservationGroupId: number }>('/api/reservations/checkout', {
        method: 'POST',
        body: {
          lines: toCheckoutLines(draftLines.value),
          customer: {
            name: customerName.value.trim(),
            email: customerEmail.value.trim(),
            phone: customerPhone.value.trim(),
          },
          paymentMethod: paymentMethod.value,
          marketingConsent: marketingConsent.value,
          deliveries: completeDeliveryRequests.value,
          marketingConsentVersion: MARKETING_CONSENT_TEXT_VERSION,
        },
      })
      reservationGroupId.value = result.reservationGroupId
      // #190: remembered from the moment the days are held, not only once
      // the payment page opens — a payment that fails to start must not
      // leave a hold this browser forgets and then collides with.
      pendingGroupId.value = result.reservationGroupId
    }
    await $fetch(`/api/reservations/${reservationGroupId.value}/accept-terms`, {
      method: 'POST',
      body: { termsVersion: TERMS_VERSION },
    })
    // D-65: on site, the e-mailed link confirms the group — no Stripe.
    if (paymentMethod.value === 'on_site') {
      await $fetch(`/api/reservations/${reservationGroupId.value}/on-site-confirmation-request`, {
        method: 'POST',
      })
      onSiteSent.value = true
      paying.value = false
      finishCheckout()
      return
    }
    const { redirectUrl } = await $fetch<{ redirectUrl: string }>('/api/payments/checkout-session', {
      method: 'POST',
      body: { reservationGroupId: reservationGroupId.value },
    })
    // #190: the draft stays until the payment succeeds (success page), so
    // leaving Stripe's page can be undone. The button stays pending until
    // the browser leaves.
    window.location.href = redirectUrl
  } catch (err: unknown) {
    error.value = messageFor(err)
    paying.value = false
    if (getErrorCode(err) === 'AssetTypeUnavailableError') await loadQuote()
  }
}
</script>

<template>
  <main class="checkout-page">
    <PublicHero>
      <h1>{{ sk.checkout.title }}</h1>
      <p>{{ onlinePaymentEnabled ? sk.checkout.lead : sk.checkout.leadOnSiteOnly }}</p>
    </PublicHero>

    <div class="checkout">

    <section v-if="onSiteSent" class="checkout__empty" role="status">
      <h2>{{ sk.checkout.onSiteSentTitle }}</h2>
      <p>{{ sk.checkout.onSiteSentBody }}</p>
      <NuxtLink to="/" class="checkout__empty-link">
        <AppButton variant="secondary">{{ sk.checkout.backToCatalogAction }}</AppButton>
      </NuxtLink>
    </section>

    <p v-else-if="!restored" class="checkout__empty" aria-busy="true">{{ sk.checkout.restoring }}</p>

    <div v-else-if="draftLines.length === 0" class="checkout__empty">
      <p>{{ sk.checkout.emptyDraft }}</p>
      <NuxtLink to="/" class="checkout__empty-link">
        <AppButton variant="primary">{{ sk.checkout.backToCatalogAction }}</AppButton>
      </NuxtLink>
    </div>

    <div v-else-if="unpaidHoldUntil && pendingGroupId" class="checkout__pending" role="status">
      <p>{{ sk.checkout.pendingNotice.replace('{time}', formatTime(unpaidHoldUntil)) }}</p>
      <NuxtLink :to="`/reservations/${pendingGroupId}/cancel`">
        <AppButton variant="primary">{{ sk.checkout.pendingResumeAction }}</AppButton>
      </NuxtLink>
    </div>

    <form v-if="restored && draftLines.length > 0" class="checkout__form" novalidate @submit.prevent="pay">

      <section class="checkout__section" aria-labelledby="checkout-tools">
        <h2 id="checkout-tools" class="checkout__heading">
          <span class="checkout__step" aria-hidden="true">1</span>{{ sk.checkout.toolsHeading }}
        </h2>
        <ul class="checkout__lines">
          <li
            v-for="{ line, index, isAccessory } in displayLines"
            :key="`${line.assetTypeId}-${line.period.startDay}-${line.period.endDay}`"
            class="checkout__line"
            :class="{ 'checkout__line--accessory': isAccessory }"
          >
            <span class="checkout__thumb" aria-hidden="true">
              <img
                v-if="line.imageUrl"
                :src="line.imageUrl"
                alt=""
                width="96"
                height="96"
              />
            </span>
            <div class="checkout__line-text">
              <span class="checkout__line-name">
                {{ line.assetTypeName }}
                <span v-if="isAccessory" class="checkout__line-kind">{{ sk.checkout.accessoryLabel }}</span>
              </span>
              <span class="checkout__line-meta">
                <DayRange
                  :start-day="line.period.startDay"
                  :end-day="line.period.endDay"
                  :start-time="line.period.startTime"
                  :end-time="line.period.endTime"
                />
                <template v-if="quote?.lines[index]?.hours !== undefined">
                  · {{ formatCount(quote.lines[index].hours!, sk.assetTypeDetail.hourCount) }}
                </template>
                <template v-else-if="quote?.lines[index]">
                  · {{ formatCount(quote.lines[index].days, sk.checkout.dayCount) }}
                </template>
                · {{ sk.checkout.unitCount.replace('{count}', String(line.quantity)) }}
              </span>
              <span v-if="quote?.lines[index]?.startsInPast" class="checkout__line-warn" role="status">
                {{ sk.checkout.lineInPast }}
              </span>
            </div>
            <div class="checkout__line-side">
              <MoneyAmount v-if="quote?.lines[index]" :amount="quote.lines[index].rentalFee" />
              <button
                type="button"
                class="checkout__remove"
                :aria-label="sk.checkout.removeLineLabel.replace('{name}', line.assetTypeName)"
                :title="sk.checkout.removeLineLabel.replace('{name}', line.assetTypeName)"
                :disabled="paying"
                @click="removeLine(index)"
              >
                <span aria-hidden="true">{{ sk.checkout.removeLineGlyph }}</span>
              </button>
            </div>
          </li>
        </ul>
        <p v-if="quoteStatus === 'loading' && !quote" aria-busy="true">{{ sk.checkout.quoteLoading }}</p>
        <AppAlert v-else-if="quoteStatus === 'error'" :message="sk.checkout.quoteError" />
        <NuxtLink to="/" class="checkout__add">
          <span class="checkout__add-mark" aria-hidden="true">{{ sk.checkout.addMoreGlyph }}</span>
          {{ sk.checkout.addMoreAction }}
        </NuxtLink>
      </section>

      <section class="checkout__section" aria-labelledby="checkout-details">
        <h2 id="checkout-details" class="checkout__heading">
          <span class="checkout__step" aria-hidden="true">2</span>{{ sk.checkout.customerDetailsHeading }}
        </h2>
        <p v-if="prefilledFromProfile" class="checkout__note" role="status">
          {{ sk.customerProfile.checkout.prefilled }}
        </p>
        <p v-else-if="customerStatus === 'signed-out'" class="checkout__note">
          <NuxtLink to="/prihlasenie">{{ sk.customerProfile.checkout.signInHint }}</NuxtLink>
        </p>
        <AppField :label="sk.checkout.nameLabel" :error="fieldErrors.name">
          <template #default="slotProps">
            <span class="checkout__input">
            <input
              :id="slotProps.id"
              ref="nameInput"
              v-model="customerName"
              type="text"
              autocomplete="name"
              autocapitalize="words"
              enterkeyhint="next"
              :aria-invalid="fieldErrors.name ? 'true' : undefined"
              :aria-describedby="slotProps.ariaDescribedby"
              :disabled="paying"
            />
            <span v-if="fieldValid.name" class="checkout__valid" aria-hidden="true" />
            </span>
          </template>
        </AppField>
        <AppField :label="sk.checkout.emailLabel" :hint="sk.checkout.emailHint" :error="fieldErrors.email">
          <template #default="slotProps">
            <span class="checkout__input">
            <input
              :id="slotProps.id"
              ref="emailInput"
              v-model="customerEmail"
              type="email"
              inputmode="email"
              autocomplete="email"
              autocapitalize="off"
              spellcheck="false"
              enterkeyhint="next"
              :aria-invalid="fieldErrors.email ? 'true' : undefined"
              :aria-describedby="slotProps.ariaDescribedby"
              :disabled="paying"
            />
            <span v-if="fieldValid.email" class="checkout__valid" aria-hidden="true" />
            </span>
          </template>
        </AppField>
        <AppField :label="sk.checkout.phoneLabel" :hint="sk.checkout.phoneHint" :error="fieldErrors.phone">
          <template #default="slotProps">
            <span class="checkout__input">
            <input
              :id="slotProps.id"
              ref="phoneInput"
              v-model="customerPhone"
              type="tel"
              inputmode="tel"
              autocomplete="tel"
              enterkeyhint="done"
              :aria-invalid="fieldErrors.phone ? 'true' : undefined"
              :aria-describedby="slotProps.ariaDescribedby"
              :disabled="paying"
            />
            <span v-if="fieldValid.phone" class="checkout__valid" aria-hidden="true" />
            </span>
          </template>
        </AppField>
      </section>

      <!-- D-74, D-75 (#282): Delivery and Collection, its own step so the
        service is seen before the payment, not tucked inside it. -->
      <section
        v-if="deliveryOffer.offered"
        class="checkout__section"
        aria-labelledby="checkout-delivery"
      >
        <h2 id="checkout-delivery" class="checkout__heading">
          <span class="checkout__step" aria-hidden="true">3</span>{{ sk.deliveryChoice.heading }}
          <span v-if="!anyHourly" class="checkout__optional">{{ sk.deliveryChoice.optionalMark }}</span>
        </h2>
        <p v-if="anyHourly" class="checkout__note">{{ sk.deliveryChoice.notForHourly }}</p>
        <DeliveryCollectionChoice
          v-else
          v-model="deliveryRequests"
          :offer="deliveryOffer"
          :quoted="quote?.delivery ?? null"
          :disabled="paying"
          :show-errors="attempted"
          :saved-addresses="customerProfile?.addresses ?? []"
        />
      </section>

      <!-- Wide screens: the payment and the button stay in view beside the
        tools and the details. A phone keeps one column (display: contents). -->
      <div class="checkout__side">
      <section class="checkout__section" aria-labelledby="checkout-payment">
        <h2 id="checkout-payment" class="checkout__heading">
          <span class="checkout__step" aria-hidden="true">{{ paymentStep }}</span>
          {{ sk.checkout.paymentHeading }}
        </h2>

        <!-- D-07/FR-21: two separate sums. The card pays the rental only; the
          deposit is cash at the counter and is as prominent as the card sum. -->
        <p
          v-if="quote?.deliveryFeeTotal && quote.deliveryFeeTotal.amount > 0"
          class="checkout__note"
        >
          {{
            sk.deliveryChoice.feeIncluded.replace('{amount}', formatMoney(quote.deliveryFeeTotal))
          }}
        </p>
        <p v-if="anyOutsideZone" class="checkout__note">{{ sk.deliveryChoice.outsideZoneNote }}</p>

        <fieldset v-if="quote && onlinePaymentEnabled && !anyHourly" class="checkout__methods" :disabled="paying">
          <legend class="checkout__methods-legend">{{ sk.checkout.paymentMethodLegend }}</legend>
          <label class="checkout__method">
            <input v-model="paymentMethod" type="radio" value="online" />
            <span class="checkout__method-text">
              <span>{{ sk.checkout.methodOnline }}</span>
              <span class="checkout__method-price">
                <MoneyAmount :amount="quote.onlineRentalFeeTotal" />
                <template v-if="quote.onlineDiscount.amount > 0">
                  ·
                  {{
                    sk.checkout.methodOnlineSaving.replace(
                      '{amount}',
                      formatMoney(quote.onlineDiscount),
                    )
                  }}
                </template>
              </span>
            </span>
          </label>
          <label class="checkout__method">
            <input v-model="paymentMethod" type="radio" value="on_site" />
            <span class="checkout__method-text">
              <span>{{ sk.checkout.methodOnSite }}</span>
              <span class="checkout__method-price"><MoneyAmount :amount="quote.rentalFeeTotal" /></span>
              <small>{{ sk.checkout.methodOnSiteHint }}</small>
            </span>
          </label>
        </fieldset>

        <dl v-if="quote && dueNow" class="checkout__amounts">
          <div class="checkout__amount">
            <dt>
              {{ paymentMethod === 'online' ? sk.checkout.payNowLabel : sk.checkout.payOnSiteLabel }}
            </dt>
            <dd><MoneyAmount :amount="dueNow" size="large" /></dd>
          </div>
          <div class="checkout__amount checkout__amount--cash">
            <dt>
              {{ sk.checkout.depositLabel }}
              <span class="checkout__amount-sub">{{
                onlinePaymentEnabled ? sk.checkout.depositSubLabel : sk.checkout.depositSubLabelOnSiteOnly
              }}</span>
            </dt>
            <dd><MoneyAmount :amount="quote.depositTotal" size="large" /></dd>
          </div>
        </dl>

        <DraftNotice>
          <p>{{ sk.draft.checkoutTermsNotice }}</p>
          <label class="checkout__terms">
            <input
              ref="termsInput"
              v-model="termsAccepted"
              type="checkbox"
              :aria-invalid="fieldErrors.terms ? 'true' : undefined"
              :aria-describedby="fieldErrors.terms ? 'checkout-terms-error' : undefined"
              :disabled="paying"
            />
            <span>{{ sk.draft.checkoutTermsAcceptLabel }}</span>
          </label>
          <p v-if="fieldErrors.terms" id="checkout-terms-error" class="checkout__field-error" role="alert">
            {{ fieldErrors.terms }}
          </p>
        </DraftNotice>
        <p>
          <NuxtLink to="/podmienky" target="_blank">{{ sk.checkout.termsPageLinkAction }}</NuxtLink>
        </p>
        <!-- #216: optional, never pre-ticked, never required to reserve. -->
        <label class="checkout__terms">
          <input v-model="marketingConsent" type="checkbox" :disabled="paying" />
          <span>{{ sk.checkout.marketingConsentLabel }}</span>
        </label>
        <p class="checkout__note">
          {{ sk.checkout.marketingConsentNote }}
          <NuxtLink to="/sukromie" target="_blank">{{ sk.checkout.marketingConsentPrivacyLink }}</NuxtLink>
        </p>
      </section>

      <!-- On a phone this bar stays at the bottom of the screen, so the sum and
        the button are always in reach, and an error appears next to them. -->
      <div class="checkout__action">
        <AppAlert :message="error" />
        <AppButton
          type="submit"
          class="checkout__pay"
          variant="primary"
          size="counter"
          :pending="paying"
          :disabled="quoteStatus !== 'loaded'"
        >
          {{
            paying
              ? paymentMethod === 'on_site'
                ? sk.checkout.sendingConfirmation
                : sk.checkout.startingPayment
              : payLabel
          }}
        </AppButton>
        <p class="checkout__note">
          {{ paymentMethod === 'on_site' ? sk.checkout.onSiteNote : sk.checkout.paymentNote }}
        </p>
      </div>
      </div>
    </form>
    </div>
  </main>
</template>

<style scoped>
.checkout-page {
  width: 100%;
}

.checkout__methods {
  display: flex;
  flex-direction: column;
  gap: var(--ht-space-2);
  margin: 0 0 var(--ht-space-3);
  padding: 0;
  border: 0;
}

.checkout__methods-legend {
  font-weight: 600;
  margin-bottom: var(--ht-space-2);
}

.checkout__method {
  display: flex;
  align-items: flex-start;
  gap: var(--ht-space-2);
  padding: var(--ht-space-3);
  border: var(--ht-line-width) solid var(--ht-line);
  border-radius: var(--ht-radius-tile);
  cursor: pointer;
}

.checkout__method:has(input:checked) {
  border-color: var(--ht-brand);
  background: var(--ht-brand-tint);
}

.checkout__method:focus-within {
  outline: var(--ht-focus-ring-width) solid var(--ht-brand);
  outline-offset: var(--ht-focus-ring-offset);
}

.checkout__method-text {
  display: flex;
  flex-direction: column;
  gap: var(--ht-space-1);
}

.checkout__method-price {
  color: var(--ht-ink-muted);
  font-size: var(--ht-text-2);
}

/* Rises into the hero band. */
.checkout {
  position: relative;
  box-sizing: border-box;
  max-width: 680px;
  width: 100%;
  margin: calc(var(--ht-hero-overlap) * -1) auto 0;
  padding: 0 var(--ht-space-4);
  display: flex;
  flex-direction: column;
  gap: var(--ht-space-4);
}

.checkout__form input[aria-invalid='true'] {
  border-color: var(--ht-danger);
}

.checkout__pending {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: var(--ht-space-3);
  padding: var(--ht-space-4);
  background: var(--ht-surface);
  border: 2px solid var(--ht-brand-light);
  border-radius: var(--ht-radius-card);
  box-shadow: var(--ht-shadow-card);
}

.checkout__pending p {
  margin: 0;
  font-weight: 600;
}

.checkout__empty {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: var(--ht-space-3);
  margin: 0;
  padding: var(--ht-space-5);
  background: var(--ht-surface);
  border-radius: var(--ht-radius-card);
  box-shadow: var(--ht-shadow-card);
}

.checkout__empty p {
  margin: 0;
}

.checkout__form {
  display: flex;
  flex-direction: column;
  gap: var(--ht-space-4);
}

/* Each part is its own card. */
.checkout__section {
  display: flex;
  flex-direction: column;
  gap: var(--ht-space-3);
  padding: var(--ht-space-5) var(--ht-space-4);
  background: var(--ht-surface);
  border-radius: var(--ht-radius-card);
  box-shadow: var(--ht-shadow-card);
}

.checkout__heading {
  display: flex;
  align-items: center;
  gap: var(--ht-space-2);
  margin: 0;
}

.checkout__optional {
  margin-inline-start: auto;
  color: var(--ht-ink-muted);
  font-size: var(--ht-text-2);
  font-weight: 400;
}

.checkout__step {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: none;
  width: var(--ht-space-6);
  height: var(--ht-space-6);
  border-radius: 50%;
  background: var(--ht-button-primary-bg);
  color: var(--ht-on-brand);
  font-weight: 700;
  font-size: var(--ht-text-2);
}

.checkout__lines {
  list-style: none;
  margin: 0;
  padding: 0;
  border-radius: var(--ht-radius-card);
  background: var(--ht-paper);
}

.checkout__line {
  display: flex;
  align-items: flex-start;
  gap: var(--ht-space-3);
  padding: var(--ht-space-3) var(--ht-space-4);
}

.checkout__thumb {
  flex: none;
  width: calc(var(--ht-space-7) + var(--ht-space-2));
  height: calc(var(--ht-space-7) + var(--ht-space-2));
  display: flex;
  align-items: center;
  justify-content: center;
  padding: var(--ht-space-1);
  box-sizing: border-box;
  border-radius: var(--ht-radius-tile);
  background: var(--ht-surface);
}

.checkout__thumb img {
  display: block;
  min-width: 0;
  min-height: 0;
  width: 100%;
  height: 100%;
  object-fit: contain;
}

.checkout__line-text {
  flex: 1;
}

.checkout__line + .checkout__line {
  border-top: 1px solid var(--ht-line);
}

.checkout__line--accessory {
  padding-left: var(--ht-space-6);
  border-top-style: dashed;
}

.checkout__line-text {
  display: flex;
  flex-direction: column;
  gap: var(--ht-space-1);
  min-width: 0;
}

.checkout__line-name {
  font-weight: 600;
  overflow-wrap: anywhere;
}

.checkout__line-kind {
  margin-left: var(--ht-space-1);
  font-weight: 400;
  font-size: var(--ht-text-1);
  color: var(--ht-ink-muted);
}

.checkout__line-meta {
  font-size: var(--ht-text-2);
  color: var(--ht-ink-muted);
}

.checkout__line-warn {
  font-size: var(--ht-text-2);
  color: var(--ht-danger);
}

.checkout__line-side {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  justify-content: space-between;
  gap: var(--ht-space-1);
  flex: none;
}

/* A small cross; its accessible name says which tool it removes. */
.checkout__remove {
  width: var(--ht-hit-min);
  height: var(--ht-hit-min);
  margin-right: calc(var(--ht-space-2) * -1);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 0;
  background: transparent;
  border: 0;
  border-radius: var(--ht-radius-tile);
  color: var(--ht-ink-muted);
  font-size: var(--ht-text-5);
  line-height: 1;
  cursor: pointer;
  transition:
    background-color var(--ht-motion),
    color var(--ht-motion);
}

.checkout__remove:hover:not(:disabled) {
  background: var(--ht-surface-sunk);
  color: var(--ht-danger);
}

/* A dashed tile the width of the list: there is room for more. */
.checkout__add {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: var(--ht-space-2);
  min-height: calc(var(--ht-hit-min) + var(--ht-space-2));
  border: 2px dashed var(--ht-line-strong);
  border-radius: var(--ht-radius-card);
  color: var(--ht-brand);
  font-weight: 600;
  text-decoration: none;
  transition:
    background-color var(--ht-motion),
    border-color var(--ht-motion);
}

.checkout__add:hover {
  border-color: var(--ht-brand);
  background: var(--ht-brand-tint);
}

.checkout__add-mark {
  font-size: var(--ht-text-4);
  line-height: 1;
}

.checkout__input {
  position: relative;
  display: block;
}

.checkout__input input {
  width: 100%;
  box-sizing: border-box;
  padding-right: var(--ht-space-7);
}

/* A drawn check mark in a green circle inside the field. */
.checkout__valid {
  position: absolute;
  right: var(--ht-space-3);
  top: 50%;
  width: var(--ht-space-5);
  height: var(--ht-space-5);
  border-radius: 50%;
  background: var(--ht-ok);
  transform: translateY(-50%);
}

.checkout__valid::after {
  content: '';
  position: absolute;
  left: 36%;
  top: 22%;
  width: 22%;
  height: 44%;
  border: solid var(--ht-on-brand);
  border-width: 0 calc(var(--ht-space-1) / 2) calc(var(--ht-space-1) / 2) 0;
  transform: rotate(45deg);
}

/* Phone: one column, the wrapper dissolves. */
.checkout__side {
  display: contents;
}

.checkout__amounts {
  display: flex;
  flex-direction: column;
  margin: 0;
  background: var(--ht-brand-tint);
  border-radius: var(--ht-radius-card);
}

.checkout__amount {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--ht-space-3);
  padding: var(--ht-space-3) var(--ht-space-4);
}

.checkout__amount dt {
  display: flex;
  flex-direction: column;
  font-weight: 600;
}

.checkout__amount dd {
  margin: 0;
  flex: none;
}

.checkout__amount--cash {
  border-top: 1px solid var(--ht-surface);
  background: var(--ht-paper);
  border-radius: 0 0 var(--ht-radius-card) var(--ht-radius-card);
}

.checkout__amount-sub {
  font-weight: 400;
  font-size: var(--ht-text-1);
  color: var(--ht-ink-muted);
}

.checkout__terms {
  display: flex;
  align-items: flex-start;
  gap: var(--ht-space-2);
  min-height: var(--ht-hit-min);
  padding-top: var(--ht-space-2);
  font-weight: 600;
  cursor: pointer;
}

.checkout__terms input {
  flex: none;
  width: var(--ht-space-5);
  height: var(--ht-space-5);
  margin: 0;
}

.checkout__field-error {
  margin: 0;
  font-size: var(--ht-text-1);
  color: var(--ht-danger);
}

/* A card floating at the bottom of a phone screen. */
.checkout__action {
  position: sticky;
  bottom: calc(var(--ht-space-3) + var(--ht-safe-bottom));
  z-index: 1;
  display: flex;
  flex-direction: column;
  gap: var(--ht-space-2);
  margin-bottom: var(--ht-space-5);
  padding: var(--ht-space-3) var(--ht-space-4);
  background: var(--ht-surface);
  border-radius: var(--ht-radius-card);
  box-shadow: var(--ht-shadow-raised);
}

.checkout__pay {
  width: 100%;
}

.checkout__note {
  margin: 0;
  text-align: center;
  font-size: var(--ht-text-1);
  color: var(--ht-ink-muted);
}

@media (min-width: 900px) {
  .checkout {
    max-width: 1200px;
    padding-bottom: var(--ht-space-7);
  }

  .checkout__form {
    display: grid;
    grid-template-columns: minmax(0, 7fr) minmax(0, 5fr);
    column-gap: var(--ht-space-5);
    row-gap: var(--ht-space-4);
    align-items: start;
  }

  .checkout__form > .checkout__section {
    grid-column: 1;
  }

  .checkout__side {
    grid-column: 2;
    grid-row: 1 / span 3;
    position: sticky;
    top: var(--ht-space-4);
    display: flex;
    flex-direction: column;
    gap: var(--ht-space-3);
  }

  .checkout__action {
    position: static;
    margin-bottom: 0;
    box-shadow: var(--ht-shadow-card);
  }
}
</style>
