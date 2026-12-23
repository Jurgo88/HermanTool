<script setup lang="ts">
// Counter surface (W3, W4, W5; issue #80/IR-12). "The thirty seconds
// the whole product exists to make fast" — scan/worklist to resolved
// intent to HandoverOut/HandoverIn, PIN re-confirmation (F8), condition
// photo capture, deposit settlement. Every write goes through Nitro
// routes that gate on requireOperator; this page declares no state
// transition itself (D-25) — it only assembles the sequence of calls
// each workflow already requires server-side.
//
// Upload sequencing (D-40): every photo (IdentityEvidence fallback,
// ConditionReport) follows request-url -> PUT the file -> confirm. The
// confirm step is not optional — an unconfirmed ConditionReport never
// satisfies FR-20's deduction check, and an unconfirmed IdentityEvidence
// row names an object that may not exist.
import { sk } from '~/i18n/sk'
import type { PhotoState } from '~/components/PhotoCapture.vue'
import { getErrorCode } from '~/utils/error-code'
import { formatDateTime, formatRentalPeriod, formatMoney, formatWeekdayDay } from '~/utils/format'
import { assetStatusLabel } from '~/utils/asset-status'
import { phoneHref } from '~/utils/phone'
import { minorToEuroInput, settlementPreview } from '~/utils/settlement'
import {
  emptyLateAttestation,
  isLateAttestationComplete,
  toBackdate,
  type LateAttestation,
} from '~/utils/late-attestation'

definePageMeta({ layout: 'counter' })

const photoStateLabels: Record<PhotoState, string> = {
  requested: sk.adminCounter.photoStateRequested,
  uploading: sk.adminCounter.photoStateUploading,
  uploaded: sk.adminCounter.photoStateUploaded,
  confirmed: sk.adminCounter.photoStateConfirmed,
  error: sk.adminCounter.photoStateError,
}

interface ReservationView {
  id: number
  reservationGroupId: number
  assetTypeId: number
  period: { startDay: string; endDay: string }
}

interface TodaysPickupView {
  reservation: ReservationView
  assetTypeName: string
  handlingNotice: string
  customerName: string
  customerId: number | null
  customerPhone: string | null
}

interface TodaysReturnView {
  reservation: ReservationView
  rentalAgreement: { id: number }
  assetTypeName: string
  customerName: string
  customerId: number | null
  customerPhone: string | null
}

interface AssetTypeView {
  id: number
  name: string
  depositAmount: { amount: number; currency: string }
}

interface ScanResolutionView {
  kind: 'handover_out' | 'handover_in' | 'asset_lookup'
  asset: { id: number; status: string }
}

interface IdentityEvidenceView {
  id: number
  createdAt: string
  confirmedAt: string | null
}

const handleAuthError = useOperatorAuthError()
const requestFetch = useRequestFetch()

const today = ref<string | null>(null)
const pickups = ref<TodaysPickupView[]>([])
const returns = ref<TodaysReturnView[]>([])
const assetTypes = ref<AssetTypeView[]>([])
const errorCode = ref<string | null>(null)
const errorMessage = ref<string | null>(null)
const info = ref<string | null>(null)

type Panel = 'none' | 'handoverOut' | 'handoverIn' | 'settlement' | 'lookup'
const panel = ref<Panel>('none')

function depositFor(assetTypeId: number): string {
  const assetType = assetTypes.value.find((a) => a.id === assetTypeId)
  if (!assetType) return ''
  return formatMoney(assetType.depositAmount)
}

async function handleFetchError(err: unknown): Promise<boolean> {
  const code = getErrorCode(err)
  // D-50/UIF-03, and a real bug this surfaced: verifyOperatorPin's wrong-PIN
  // rejection and requireOperator's session-expired rejection are both a
  // 401 — indistinguishable without the code. Treating every 401 as
  // "redirect to /login" silently discarded an in-progress HandoverOut/
  // HandoverIn/Settlement (uploaded photos, scanned tag) the moment an
  // Operator mistyped a PIN. Only a genuine sign-in expiry (no code — it
  // never goes through a translate*Error function) is handled here, and
  // mid-task it is asked for again over the page, keeping the photos and
  // the scanned tag (#313, S-23).
  if ((await handleAuthError(err)) !== 'unhandled') return true
  errorMessage.value = null
  errorCode.value = code ?? 'UNKNOWN'
  return false
}

async function loadWorklist() {
  try {
    const [worklist, catalog] = await Promise.all([
      requestFetch<{ today: string; pickups: TodaysPickupView[]; returns: TodaysReturnView[] }>(
        '/api/handover/today',
      ),
      requestFetch<AssetTypeView[]>('/api/catalog/asset-types'),
    ])
    today.value = worklist.today
    pickups.value = worklist.pickups
    returns.value = worklist.returns
    assetTypes.value = catalog
  } catch (err: unknown) {
    await handleFetchError(err)
  }
}

// The PUT goes straight to storage (D-40), so a failure there carries no
// server code of its own; it gets one here, so the Operator reads what
// failed rather than "something went wrong".
async function uploadFile(url: string, file: File): Promise<void> {
  try {
    await $fetch(url, { method: 'PUT', body: file, headers: { 'content-type': file.type } })
  } catch {
    throw { data: { code: 'StorageUploadFailedError' } }
  }
}

await loadWorklist()

// The counter phone stays open all day while Customers pay online, so the
// worklist is fetched again whenever the app comes back to the front. Never
// mid-task: a refresh must not move rows under an Operator's thumb.
function onVisibilityChange() {
  if (document.visibilityState === 'visible' && panel.value === 'none') void loadWorklist()
}
onMounted(() => document.addEventListener('visibilitychange', onVisibilityChange))
onBeforeUnmount(() => document.removeEventListener('visibilitychange', onVisibilityChange))

// ---------------------------------------------------------------------
// Global scan (handover_in / asset_lookup — handover_out needs a
// worklist row's reservation+customer context first, see below).
// ---------------------------------------------------------------------
const scanning = ref(false)
const lookupResult = ref<ScanResolutionView | null>(null)

async function submitScan(tagCode: string) {
  errorCode.value = null
  errorMessage.value = null
  info.value = null
  scanning.value = true
  try {
    const result = await $fetch<ScanResolutionView>('/api/handover/scan', {
      method: 'POST',
      body: { tagCode },
    })
    if (result.kind === 'handover_in') {
      startHandoverIn(tagCode)
    } else {
      lookupResult.value = result
      panel.value = 'lookup'
    }
  } catch (err: unknown) {
    await handleFetchError(err)
  } finally {
    scanning.value = false
  }
}

function resetToWorklist() {
  panel.value = 'none'
  errorCode.value = null
  errorMessage.value = null
  info.value = null
  lookupResult.value = null
}

// ---------------------------------------------------------------------
// HandoverOut (W3 identity verification, then W4)
// ---------------------------------------------------------------------
const activePickup = ref<TodaysPickupView | null>(null)
const evidenceList = ref<IdentityEvidenceView[]>([])
const verificationDone = ref(false)
const evidenceFile = ref<File | null>(null)
const uploadingEvidence = ref(false)
const rejectionReason = ref('')

const outTagCode = ref('')
const outLate = ref<LateAttestation>(emptyLateAttestation())
const outPhotos = ref<File[]>([])
const outPhotoStates = ref<PhotoState[]>([])
const outUploadUrls = ref<string[]>([])
const outConditionReportId = ref<number | null>(null)
const outRentalAgreementId = ref<number | null>(null)
const submittingHandoverOut = ref(false)
const showOutPinPrompt = ref(false)

watch(outPhotos, (files) => {
  outPhotoStates.value = files.map((_, i) => outPhotoStates.value[i] ?? 'requested')
})

const handoverOutBackGuard = computed(() =>
  uploadingEvidence.value || outPhotos.value.length > 0 ? sk.adminCounter.handoverOutBackGuard : null,
)

// S-09: the photo is shown before it is uploaded, so a blurred one is
// retaken rather than sent.
const evidencePreviewUrl = ref<string | null>(null)

function setEvidenceFile(file: File | null) {
  if (evidencePreviewUrl.value) URL.revokeObjectURL(evidencePreviewUrl.value)
  evidenceFile.value = file
  evidencePreviewUrl.value = file ? URL.createObjectURL(file) : null
}
onBeforeUnmount(() => setEvidenceFile(null))

async function startHandoverOut(pickup: TodaysPickupView) {
  errorCode.value = null
  errorMessage.value = null
  info.value = null
  activePickup.value = pickup
  verificationDone.value = false
  setEvidenceFile(null)
  outTagCode.value = ''
  outTagCheck.value = { state: 'idle' }
  outPhotos.value = []
  outLate.value = emptyLateAttestation()
  panel.value = 'handoverOut'

  if (pickup.customerId) {
    try {
      evidenceList.value = await requestFetch<IdentityEvidenceView[]>(
        `/api/handover/customers/${pickup.customerId}/identity-evidence`,
      )
    } catch (err: unknown) {
      await handleFetchError(err)
    }
  }
}

async function viewEvidence(identityEvidenceId: number) {
  if (!activePickup.value?.customerId) return
  errorCode.value = null
  errorMessage.value = null
  try {
    const { readUrl } = await $fetch<{ readUrl: string }>(
      `/api/handover/customers/${activePickup.value.customerId}/identity-evidence/${identityEvidenceId}/read-url`,
    )
    window.open(readUrl, '_blank', 'noopener')
  } catch (err: unknown) {
    await handleFetchError(err)
  }
}

function onEvidenceFileChange(event: Event) {
  const input = event.target as HTMLInputElement
  setEvidenceFile(input.files?.[0] ?? null)
  // Lets the same camera shot be chosen again after a retake is cancelled.
  input.value = ''
}

async function captureEvidenceFallback() {
  if (!activePickup.value?.customerId || !evidenceFile.value) return
  errorCode.value = null
  errorMessage.value = null
  uploadingEvidence.value = true
  try {
    const customerId = activePickup.value.customerId
    const { identityEvidenceId, uploadUrl } = await $fetch<{
      identityEvidenceId: number
      uploadUrl: string
    }>(`/api/handover/customers/${customerId}/identity-evidence`, {
      method: 'POST',
      body: { contentType: evidenceFile.value.type },
    })
    await uploadFile(uploadUrl, evidenceFile.value)
    await $fetch(
      `/api/handover/customers/${customerId}/identity-evidence/${identityEvidenceId}/confirm`,
      {
        method: 'POST',
      },
    )
    evidenceList.value = await requestFetch<IdentityEvidenceView[]>(
      `/api/handover/customers/${customerId}/identity-evidence`,
    )
    setEvidenceFile(null)
  } catch (err: unknown) {
    await handleFetchError(err)
  } finally {
    uploadingEvidence.value = false
  }
}

async function recordVerification(identityEvidenceId: number, outcome: 'verified' | 'rejected') {
  if (!activePickup.value?.customerId) return
  errorCode.value = null
  errorMessage.value = null
  try {
    await $fetch(`/api/handover/customers/${activePickup.value.customerId}/identity-verification`, {
      method: 'POST',
      body: {
        identityEvidenceId,
        outcome,
        reason: outcome === 'rejected' ? rejectionReason.value || 'Nezhoduje sa' : undefined,
      },
    })
    if (outcome === 'verified') {
      verificationDone.value = true
      info.value = sk.adminCounter.verificationRecorded
    }
  } catch (err: unknown) {
    await handleFetchError(err)
  }
}

async function uploadOneOutPhoto(index: number) {
  const file = outPhotos.value[index]
  const url = outUploadUrls.value[index]
  if (!file || !url) return
  outPhotoStates.value[index] = 'uploading'
  try {
    await uploadFile(url, file)
    outPhotoStates.value[index] = 'uploaded'
  } catch {
    outPhotoStates.value[index] = 'error'
  }
}

async function finishHandoverOut() {
  if (!outConditionReportId.value || !outRentalAgreementId.value) return
  try {
    await $fetch(`/api/handover/condition-reports/${outConditionReportId.value}/confirm`, {
      method: 'POST',
    })
    outPhotoStates.value = outPhotoStates.value.map(() => 'confirmed')
    info.value = sk.adminCounter.handoverOutSuccess.replace(
      '{id}',
      String(outRentalAgreementId.value),
    )
    panel.value = 'none'
    activePickup.value = null
    await loadWorklist()
  } catch (err: unknown) {
    await handleFetchError(err)
  }
}

async function retryOutPhoto(index: number) {
  await uploadOneOutPhoto(index)
  if (outPhotoStates.value.every((s) => s === 'uploaded')) await finishHandoverOut()
}

// S-17: a late record needs its time and reason before the PIN is asked for.
function requestOutPin() {
  if (outPhotos.value.length === 0) return
  if (outTagCheck.value.state === 'mismatch' || outTagCheck.value.state === 'unknown') return
  if (!isLateAttestationComplete(outLate.value)) {
    errorCode.value = null
    errorMessage.value = sk.lateAttestation.incomplete
    return
  }
  errorMessage.value = null
  showOutPinPrompt.value = true
}

function requestInPin() {
  if (inPhotos.value.length === 0) return
  if (!isLateAttestationComplete(inLate.value)) {
    errorCode.value = null
    errorMessage.value = sk.lateAttestation.incomplete
    return
  }
  errorMessage.value = null
  showInPinPrompt.value = true
}

async function confirmHandoverOut(pin: string) {
  if (!activePickup.value) return
  errorCode.value = null
  errorMessage.value = null
  submittingHandoverOut.value = true
  try {
    const pickup = activePickup.value
    const result = await $fetch<{
      rentalAgreement: { id: number }
      conditionReport: { id: number }
      conditionPhotoUploadUrls: string[]
    }>('/api/handover/handover-out', {
      method: 'POST',
      body: {
        tagCode: outTagCode.value,
        reservationId: pickup.reservation.id,
        customerId: pickup.customerId,
        conditionPhotoContentTypes: outPhotos.value.map((f) => f.type),
        pin,
        backdate: toBackdate(outLate.value),
      },
    })

    outUploadUrls.value = result.conditionPhotoUploadUrls
    outConditionReportId.value = result.conditionReport.id
    outRentalAgreementId.value = result.rentalAgreement.id

    await Promise.all(outPhotos.value.map((_, i) => uploadOneOutPhoto(i)))
    if (outPhotoStates.value.every((s) => s === 'uploaded')) {
      await finishHandoverOut()
    } else {
      errorCode.value = null
      errorMessage.value = null
      errorMessage.value = sk.adminCounter.photoUploadFailed
    }
  } catch (err: unknown) {
    await handleFetchError(err)
  } finally {
    submittingHandoverOut.value = false
    showOutPinPrompt.value = false
  }
}

// ---------------------------------------------------------------------
// HandoverIn (W5) then Settlement
// ---------------------------------------------------------------------
const inTagCode = ref('')
const inLate = ref<LateAttestation>(emptyLateAttestation())
const inPhotos = ref<File[]>([])
const inPhotoStates = ref<PhotoState[]>([])
const inUploadUrls = ref<string[]>([])
const inConditionReportId = ref<number | null>(null)
const submittingHandoverIn = ref(false)
const showInPinPrompt = ref(false)

watch(inPhotos, (files) => {
  inPhotoStates.value = files.map((_, i) => inPhotoStates.value[i] ?? 'requested')
})

const handoverInBackGuard = computed(() =>
  inPhotos.value.length > 0 ? sk.adminCounter.handoverInBackGuard : null,
)
const settlingAgreementId = ref<number | null>(null)

// S-10, FR-18 (#381): the tag is named before the PIN, so a neighbouring
// label caught by the camera is seen on screen, not as a refused HandoverOut.
// Advisory only — the server still refuses a mismatch (AssetTypeMismatchError).
type OutTagCheck =
  | { state: 'idle' }
  | { state: 'match'; name: string }
  | { state: 'mismatch'; name: string }
  | { state: 'unknown'; tag: string }
const outTagCheck = ref<OutTagCheck>({ state: 'idle' })
let outTagCheckSeq = 0

async function checkOutTag(tagCode: string) {
  const code = tagCode.trim()
  const seq = ++outTagCheckSeq
  if (!code || !activePickup.value) {
    outTagCheck.value = { state: 'idle' }
    return
  }
  try {
    const { asset } = await $fetch<{ asset: { assetTypeId: number } }>(
      `/api/handover/tags/${encodeURIComponent(code)}`,
    )
    if (seq !== outTagCheckSeq) return
    const name = assetTypes.value.find((a) => a.id === asset.assetTypeId)?.name ?? code
    outTagCheck.value =
      asset.assetTypeId === activePickup.value?.reservation.assetTypeId
        ? { state: 'match', name }
        : { state: 'mismatch', name }
  } catch (err) {
    if (seq !== outTagCheckSeq) return
    if (getErrorCode(err) === 'ScanEventTagNotBoundError') {
      outTagCheck.value = { state: 'unknown', tag: code }
      return
    }
    // Anything else: no verdict here; the HandoverOut itself still decides.
    outTagCheck.value = { state: 'idle' }
    await handleAuthError(err)
  }
}

function onOutTagScanned(tagCode: string) {
  outTagCode.value = tagCode
  void checkOutTag(tagCode)
}

function rescanOutTag() {
  outTagCheckSeq++
  outTagCode.value = ''
  outTagCheck.value = { state: 'idle' }
}

watch(outTagCode, (value) => {
  if (!value.trim()) outTagCheck.value = { state: 'idle' }
})

function startHandoverIn(tagCode: string) {
  errorCode.value = null
  errorMessage.value = null
  info.value = null
  inTagCode.value = tagCode
  inPhotos.value = []
  inLate.value = emptyLateAttestation()
  panel.value = 'handoverIn'
}

async function uploadOneInPhoto(index: number) {
  const file = inPhotos.value[index]
  const url = inUploadUrls.value[index]
  if (!file || !url) return
  inPhotoStates.value[index] = 'uploading'
  try {
    await uploadFile(url, file)
    inPhotoStates.value[index] = 'uploaded'
  } catch {
    inPhotoStates.value[index] = 'error'
  }
}

async function finishHandoverIn() {
  if (!inConditionReportId.value || !settlingAgreementId.value) return
  try {
    await $fetch(`/api/handover/condition-reports/${inConditionReportId.value}/confirm`, {
      method: 'POST',
    })
    inPhotoStates.value = inPhotoStates.value.map(() => 'confirmed')
    info.value = sk.adminCounter.handoverInSuccess
    panel.value = 'settlement'
    await loadPairedEvidenceStatus(settlingAgreementId.value)
  } catch (err: unknown) {
    await handleFetchError(err)
  }
}

async function retryInPhoto(index: number) {
  await uploadOneInPhoto(index)
  if (inPhotoStates.value.every((s) => s === 'uploaded')) await finishHandoverIn()
}

async function confirmHandoverIn(pin: string) {
  errorCode.value = null
  errorMessage.value = null
  submittingHandoverIn.value = true
  try {
    const result = await $fetch<{
      rentalAgreement: { id: number }
      conditionReport: { id: number }
      conditionPhotoUploadUrls: string[]
      depositTaken: { amount: number; currency: string }
    }>('/api/handover/handover-in', {
      method: 'POST',
      body: {
        tagCode: inTagCode.value,
        conditionPhotoContentTypes: inPhotos.value.map((f) => f.type),
        pin,
        backdate: toBackdate(inLate.value),
      },
    })

    inUploadUrls.value = result.conditionPhotoUploadUrls
    inConditionReportId.value = result.conditionReport.id
    settlingAgreementId.value = result.rentalAgreement.id
    // S-12 (#341): start from the full deposit back; the Operator lowers it
    // only for a deduction.
    depositTaken.value = result.depositTaken
    returnedAmountEuros.value = minorToEuroInput(result.depositTaken.amount)

    await Promise.all(inPhotos.value.map((_, i) => uploadOneInPhoto(i)))
    if (inPhotoStates.value.every((s) => s === 'uploaded')) {
      await finishHandoverIn()
    } else {
      errorCode.value = null
      errorMessage.value = sk.adminCounter.photoUploadFailed
    }
  } catch (err: unknown) {
    await handleFetchError(err)
  } finally {
    submittingHandoverIn.value = false
    showInPinPrompt.value = false
  }
}

// D-77 (#289): Settlement waits for an attested late-return surcharge.
const lateReturnBlocking = ref(false)
const returnedAmountEuros = ref<string | number>('')
const deductionReason = ref('')
// S-12 (FR-21, #341): the deposit recorded at HandoverOut, from the server.
const depositTaken = ref<{ amount: number; currency: string } | null>(null)
const preview = computed(() =>
  depositTaken.value ? settlementPreview(depositTaken.value, returnedAmountEuros.value) : null,
)
const settlementSubmittable = computed(
  () =>
    !lateReturnBlocking.value &&
    preview.value !== null &&
    preview.value.returned !== null &&
    !preview.value.exceedsDeposit,
)
const submittingSettlement = ref(false)
const showSettlementPinPrompt = ref(false)

// D-49, FR-20: shown before a deduction is attempted, not only found out
// from the server's own refusal — the check itself still lives
// exclusively in completeSettlement.
const pairedEvidenceOut = ref(false)
const pairedEvidenceIn = ref(false)
const pairedEvidenceComplete = computed(() => pairedEvidenceOut.value && pairedEvidenceIn.value)

async function loadPairedEvidenceStatus(rentalAgreementId: number) {
  try {
    const reports = await requestFetch<{ stage: string; confirmedAt: string | null }[]>(
      `/api/handover/rental-agreements/${rentalAgreementId}/condition-reports`,
    )
    pairedEvidenceOut.value = reports.some(
      (r) => r.stage === 'handover_out' && r.confirmedAt !== null,
    )
    pairedEvidenceIn.value = reports.some(
      (r) => r.stage === 'handover_in' && r.confirmedAt !== null,
    )
  } catch (err: unknown) {
    await handleFetchError(err)
  }
}

async function confirmSettlement(pin: string) {
  const returnedAmount = preview.value?.returned
  if (!settlingAgreementId.value || !returnedAmount || preview.value?.exceedsDeposit) return
  errorCode.value = null
  errorMessage.value = null
  submittingSettlement.value = true
  try {
    await $fetch(`/api/handover/rental-agreements/${settlingAgreementId.value}/settlement`, {
      method: 'POST',
      body: {
        returnedAmount,
        deductionReason: deductionReason.value || undefined,
        pin,
      },
    })
    info.value = sk.adminCounter.settlementSuccess
    panel.value = 'none'
    settlingAgreementId.value = null
    returnedAmountEuros.value = ''
    deductionReason.value = ''
    depositTaken.value = null
    pairedEvidenceOut.value = false
    pairedEvidenceIn.value = false
    await loadWorklist()
  } catch (err: unknown) {
    await handleFetchError(err)
  } finally {
    submittingSettlement.value = false
    showSettlementPinPrompt.value = false
  }
}
</script>

<template>
  <main>
    <!-- NFR-11: exactly one h1 per screen — every other panel below
      renders its own via StepHeader (C-17), so this one is conditional
      on being the only one on screen. -->
    <!-- C-20 on the counter: only on the home, never inside a task. -->
    <OperatorBar v-if="panel === 'none'" surface="counter" />
    <header v-if="panel === 'none'" class="counter-heading">
      <h1>{{ sk.adminCounter.title }}</h1>
      <p v-if="today" class="counter-heading__day">{{ formatWeekdayDay(today) }}</p>
    </header>
    <AppAlert :code="errorCode" :message="errorMessage" />
    <AppAlert v-if="info" variant="info" :message="info" />

    <section v-if="panel === 'none'">
      <section>
        <h2>{{ sk.adminCounter.scanHeading }}</h2>
        <ScanTarget
          :hint-text="sk.adminCounter.scanHint"
          :denied-text="sk.adminCounter.scanCameraDenied"
          :unsupported-text="sk.adminCounter.scanCameraUnsupported"
          :manual-label="sk.adminCounter.scanLabel"
          :manual-action="sk.adminCounter.scanAction"
          :scanning-label="sk.adminCounter.scanning"
          :pending="scanning"
          @scan="submitScan"
        />
      </section>

      <section>
        <h2>{{ sk.adminCounter.pickupsHeading }}</h2>
        <EmptyState v-if="pickups.length === 0" :message="sk.adminCounter.noPickups" />
        <TwoClockRow
          v-for="pickup in pickups"
          :key="pickup.reservation.id"
          :title="`${pickup.customerName} — ${pickup.assetTypeName}`"
          :expected-label="sk.adminCounter.expectedLabel"
          :expected-value="
            formatRentalPeriod(pickup.reservation.period)
          "
          :actual-label="sk.adminCounter.actualLabelPickup"
          :actual-value="sk.adminCounter.actualValueNotPickedUp"
        >
          <p v-if="pickup.handlingNotice" class="counter-notice" role="note">
            <strong>{{ sk.adminCounter.handlingNoticeLabel }}</strong> {{ pickup.handlingNotice }}
          </p>
          <div class="counter-actions">
            <AppButton
              variant="primary"
              size="counter"
              class="counter-submit"
              @click="startHandoverOut(pickup)"
            >
              {{ sk.adminCounter.handoverOutAction }}
            </AppButton>
            <a v-if="pickup.customerPhone" :href="phoneHref(pickup.customerPhone)" class="counter-link">
              {{ sk.adminCounter.callCustomerAction.replace('{phone}', pickup.customerPhone) }}
            </a>
          </div>
        </TwoClockRow>
      </section>

      <section>
        <h2>{{ sk.adminCounter.returnsHeading }}</h2>
        <EmptyState v-if="returns.length === 0" :message="sk.adminCounter.noReturns" />
        <TwoClockRow
          v-for="ret in returns"
          :key="ret.reservation.id"
          :title="`${ret.customerName} — ${ret.assetTypeName}`"
          :expected-label="sk.adminCounter.expectedLabel"
          :expected-value="
            formatRentalPeriod(ret.reservation.period)
          "
          :actual-label="sk.adminCounter.actualLabelReturn"
          :actual-value="sk.adminCounter.actualValueWithCustomer"
        >
          <a v-if="ret.customerPhone" :href="phoneHref(ret.customerPhone)" class="counter-link">
            {{ sk.adminCounter.callCustomerAction.replace('{phone}', ret.customerPhone) }}
          </a>
        </TwoClockRow>
      </section>

      <section>
        <h2>{{ sk.adminCounter.worklistNavHeading }}</h2>
        <div class="counter-links">
          <NuxtLink to="/admin/counter/overdue" class="counter-link">{{
            sk.adminCounter.overdueNavAction
          }}</NuxtLink>
          <NuxtLink to="/admin/counter/no-shows" class="counter-link">{{
            sk.adminCounter.noShowsNavAction
          }}</NuxtLink>
        </div>
      </section>
    </section>

    <section v-else-if="panel === 'lookup'">
      <StepHeader :title="sk.adminCounter.lookupHeading" @back="resetToWorklist" />
      <template v-if="lookupResult">
        <p>
          {{
            sk.adminCounter.assetLookupResult
              .replace('{assetId}', String(lookupResult.asset.id))
              .replace('{status}', assetStatusLabel(lookupResult.asset.status))
          }}
        </p>
        <NuxtLink :to="`/admin/counter/assets/${lookupResult.asset.id}`" class="counter-link">
          {{ sk.adminCounter.openAssetAction }}
        </NuxtLink>
      </template>
    </section>

    <section v-else-if="panel === 'handoverOut' && activePickup">
      <StepHeader
        :title="
          sk.adminCounter.handoverOutHeading.replace('{customerName}', activePickup.customerName)
        "
        :guard-message="handoverOutBackGuard"
        @back="resetToWorklist"
      />

      <!-- D-55 (#304): information to pass on, never a step to attest. -->
      <p v-if="activePickup.handlingNotice" class="counter-notice" role="note">
        <strong>{{ sk.adminCounter.handlingNoticeLabel }}</strong> {{ activePickup.handlingNotice }}
      </p>

      <!-- D-65: the rental fee, paid online or taken on site, before anything goes out. -->
      <OnSitePaymentAttestation
        v-if="verificationDone"
        :reservation-group-id="activePickup.reservation.reservationGroupId"
      />
      <section v-if="!verificationDone">
        <h3>{{ sk.adminCounter.identityVerificationHeading }}</h3>
        <p v-if="evidenceList.length === 0">{{ sk.adminCounter.noEvidence }}</p>
        <ul v-else class="counter-evidence">
          <li v-for="evidence in evidenceList" :key="evidence.id" class="counter-evidence__row">
            <p class="counter-evidence__meta">
              {{
                sk.adminCounter.evidenceUploadedAt.replace(
                  '{date}',
                  formatDateTime(evidence.createdAt),
                )
              }}
              <span v-if="!evidence.confirmedAt" class="counter-evidence__flag">{{
                sk.adminCounter.evidenceUnconfirmed
              }}</span>
            </p>
            <AppButton variant="secondary" size="counter" @click="viewEvidence(evidence.id)">{{
              sk.adminCounter.viewEvidenceAction
            }}</AppButton>
            <AppButton
              variant="primary"
              size="counter"
              @click="recordVerification(evidence.id, 'verified')"
            >
              {{ sk.adminCounter.verifiedAction }}
            </AppButton>
            <AppButton
              variant="danger"
              size="counter"
              :disabled="rejectionReason.trim() === ''"
              @click="recordVerification(evidence.id, 'rejected')"
            >
              {{ sk.adminCounter.rejectedAction }}
            </AppButton>
          </li>
        </ul>
        <AppField
          v-if="evidenceList.length > 0"
          :label="sk.adminCounter.rejectionReasonLabel"
          :hint="sk.adminCounter.rejectionNeedsReason"
        >
          <template #default="slotProps">
            <input
              :id="slotProps.id"
              v-model="rejectionReason"
              type="text"
              autocomplete="off"
              :aria-describedby="slotProps.ariaDescribedby"
            />
          </template>
        </AppField>

        <h4>{{ sk.adminCounter.captureFallbackHeading }}</h4>
        <img
          v-if="evidencePreviewUrl"
          :src="evidencePreviewUrl"
          :alt="sk.adminCounter.evidencePreviewAlt"
          class="counter-capture__preview"
        />
        <!-- The whole label is the counter-size target; the input inside is
          visually hidden but keeps its focus. Two sources: the camera
          (capture opens it straight away on a phone) and a photo already on
          the device — a gallery on a phone, the disk on a computer. -->
        <div class="counter-capture-sources">
          <label class="counter-capture" :class="{ 'counter-capture--retake': evidenceFile }">
            <input
              type="file"
              accept="image/*"
              capture="environment"
              class="counter-capture__input"
              :disabled="uploadingEvidence"
              @change="onEvidenceFileChange"
            />
            {{ evidenceFile ? sk.adminCounter.evidenceRetakeAction : sk.adminCounter.evidenceTakeAction }}
          </label>
          <label class="counter-capture counter-capture--retake">
            <input
              type="file"
              accept="image/*"
              class="counter-capture__input"
              :disabled="uploadingEvidence"
              @change="onEvidenceFileChange"
            />
            {{
              evidenceFile ? sk.adminCounter.evidenceChooseOtherAction : sk.adminCounter.evidenceChooseAction
            }}
          </label>
        </div>
        <AppButton
          v-if="evidenceFile"
          variant="primary"
          size="counter"
          class="counter-submit"
          :pending="uploadingEvidence"
          @click="captureEvidenceFallback"
        >
          {{ uploadingEvidence ? sk.adminCounter.uploading : sk.adminCounter.uploadAction }}
        </AppButton>
      </section>

      <form v-else @submit.prevent="requestOutPin">
        <!-- The deposit is a cash instruction to the Customer (S-10): large, first. -->
        <p class="counter-deposit">
          {{
            sk.adminCounter.depositLabel.replace(
              '{amount}',
              depositFor(activePickup.reservation.assetTypeId),
            )
          }}
        </p>
        <!-- S-10, FR-18 (#377): the tag scan chooses the Asset instance. The
          camera fills the field below; typing stays the fallback (D-45). -->
        <ScanTarget
          v-if="!outTagCode"
          :with-manual="false"
          :hint-text="sk.adminCounter.scanHint"
          :denied-text="sk.adminCounter.scanCameraDenied"
          :unsupported-text="sk.adminCounter.scanCameraUnsupported"
          :manual-label="sk.adminCounter.scanLabel"
          :manual-action="sk.adminCounter.scanAction"
          :scanning-label="sk.adminCounter.scanning"
          @scan="onOutTagScanned"
        />
        <AppField :label="sk.adminCounter.tagCodeLabel">
          <template #default="slotProps">
            <input
              :id="slotProps.id"
              v-model="outTagCode"
              type="text"
              required
              autocomplete="off"
              autocapitalize="characters"
              spellcheck="false"
              @change="checkOutTag(outTagCode)"
            />
          </template>
        </AppField>
        <p v-if="outTagCheck.state === 'match'">
          {{ sk.adminCounter.scannedAsset.replace('{name}', outTagCheck.name) }}
        </p>
        <AppAlert
          v-else-if="outTagCheck.state === 'mismatch'"
          :message="
            sk.adminCounter.scannedAssetMismatch
              .replace('{name}', outTagCheck.name)
              .replace('{reserved}', activePickup.assetTypeName)
          "
        />
        <AppAlert
          v-else-if="outTagCheck.state === 'unknown'"
          :message="sk.adminCounter.scannedTagUnknown.replace('{tag}', outTagCheck.tag)"
        />
        <AppButton v-if="outTagCode" type="button" variant="secondary" size="counter" @click="rescanOutTag">
          {{ sk.adminCounter.rescanAction }}
        </AppButton>
        <PhotoCapture
          v-model="outPhotos"
          :states="outPhotoStates"
          :label="sk.adminCounter.conditionPhotosLabel"
          :add-label="sk.adminCounter.conditionPhotosAddAction"
          :state-labels="photoStateLabels"
          :retry-label="sk.adminCounter.retryPhotoAction"
          :remove-label="sk.adminCounter.removePhotoAction"
          @retry="retryOutPhoto"
        />
        <LateAttestationFields v-model="outLate" />
        <AppButton
          type="submit"
          size="counter"
          class="counter-submit"
          :disabled="outPhotos.length === 0"
        >
          {{ sk.adminCounter.submitHandoverOutAction }}
        </AppButton>
        <p v-if="outPhotos.length === 0" class="counter-hint">
          {{ sk.adminCounter.photosRequiredHint }}
        </p>
      </form>
      <PinPrompt
        :open="showOutPinPrompt"
        :pending="submittingHandoverOut"
        :pending-label="sk.adminCounter.submittingHandoverOut"
        @confirm="confirmHandoverOut"
        @close="showOutPinPrompt = false"
      />
    </section>

    <section v-else-if="panel === 'handoverIn'">
      <StepHeader
        :title="sk.adminCounter.handoverInHeading"
        :guard-message="handoverInBackGuard"
        @back="resetToWorklist"
      />
      <form @submit.prevent="requestInPin">
        <AppField :label="sk.adminCounter.tagCodeLabel">
          <template #default="slotProps">
            <input :id="slotProps.id" v-model="inTagCode" type="text" readonly />
          </template>
        </AppField>
        <PhotoCapture
          v-model="inPhotos"
          :states="inPhotoStates"
          :label="sk.adminCounter.conditionPhotosInLabel"
          :add-label="sk.adminCounter.conditionPhotosAddAction"
          :state-labels="photoStateLabels"
          :retry-label="sk.adminCounter.retryPhotoAction"
          :remove-label="sk.adminCounter.removePhotoAction"
          @retry="retryInPhoto"
        />
        <LateAttestationFields v-model="inLate" />
        <AppButton
          type="submit"
          size="counter"
          class="counter-submit"
          :disabled="inPhotos.length === 0"
        >
          {{ sk.adminCounter.submitHandoverInAction }}
        </AppButton>
        <p v-if="inPhotos.length === 0" class="counter-hint">
          {{ sk.adminCounter.photosRequiredHint }}
        </p>
      </form>
      <PinPrompt
        :open="showInPinPrompt"
        :pending="submittingHandoverIn"
        :pending-label="sk.adminCounter.submittingHandoverIn"
        @confirm="confirmHandoverIn"
        @close="showInPinPrompt = false"
      />
    </section>

    <section v-else-if="panel === 'settlement'">
      <StepHeader :title="sk.adminCounter.settlementHeading" :show-back="false" />
      <p>
        {{ sk.adminCounter.pairedEvidenceOutLabel }}:
        {{
          pairedEvidenceOut
            ? sk.adminCounter.pairedEvidenceOk
            : sk.adminCounter.pairedEvidenceMissing
        }}
        · {{ sk.adminCounter.pairedEvidenceInLabel }}:
        {{
          pairedEvidenceIn
            ? sk.adminCounter.pairedEvidenceOk
            : sk.adminCounter.pairedEvidenceMissing
        }}
      </p>
      <p v-if="!pairedEvidenceComplete">{{ sk.adminCounter.pairedEvidenceIncompleteNote }}</p>
      <LateReturnSurcharge
        v-if="settlingAgreementId"
        :rental-agreement-id="settlingAgreementId"
        @status="lateReturnBlocking = $event.blocking"
      />
      <!-- S-12 (FR-21, #341): what was taken and what goes back — cash the
        Operator hands over, so large and first, like S-10's deposit. -->
      <dl v-if="depositTaken" class="counter-settlement">
        <div>
          <dt>{{ sk.adminCounter.depositTakenLabel }}</dt>
          <dd>{{ formatMoney(depositTaken) }}</dd>
        </div>
        <div v-if="preview?.returned && !preview.exceedsDeposit" class="counter-settlement__return">
          <dt>{{ sk.adminCounter.returnToCustomerLabel }}</dt>
          <dd>{{ formatMoney(preview.returned) }}</dd>
        </div>
        <div v-if="preview?.deduction">
          <dt>{{ sk.adminCounter.deductionLabel }}</dt>
          <dd>{{ formatMoney(preview.deduction) }}</dd>
        </div>
      </dl>
      <form @submit.prevent="showSettlementPinPrompt = true">
        <AppField
          :label="sk.adminCounter.returnedAmountLabel"
          :error="
            preview?.exceedsDeposit
              ? sk.adminCounter.returnedExceedsDeposit
              : preview && preview.returned === null && returnedAmountEuros !== ''
                ? sk.adminCounter.returnedAmountInvalid
                : null
          "
        >
          <template #default="slotProps">
            <input
              :id="slotProps.id"
              v-model="returnedAmountEuros"
              type="number"
              inputmode="decimal"
              min="0"
              :max="depositTaken ? minorToEuroInput(depositTaken.amount) : undefined"
              step="0.01"
              required
            />
          </template>
        </AppField>
        <AppField :label="sk.adminCounter.deductionReasonLabel">
          <template #default="slotProps">
            <input
              :id="slotProps.id"
              v-model="deductionReason"
              type="text"
              autocomplete="off"
              :required="!!preview?.deduction"
              :disabled="!pairedEvidenceComplete"
            />
          </template>
        </AppField>
        <AppButton type="submit" size="counter" class="counter-submit" :disabled="!settlementSubmittable">{{
          sk.adminCounter.submitSettlementAction
        }}</AppButton>
      </form>
      <PinPrompt
        :open="showSettlementPinPrompt"
        :pending="submittingSettlement"
        :pending-label="sk.adminCounter.submittingSettlement"
        @confirm="confirmSettlement"
        @close="showSettlementPinPrompt = false"
      />
    </section>
  </main>
</template>

<style scoped>
/* S-08: which day the lists are for, from the server, under the title. */
.counter-heading h1 {
  margin: 0;
}

.counter-heading__day {
  margin: var(--ht-space-1) 0 0;
  color: var(--ht-ink-muted);
  font-size: var(--ht-text-3);
}

/* D-55 (#304): the AssetType's operating caution, solid so it reads at a
 * glance on the dark counter surface. */
.counter-notice {
  margin: 0 0 var(--ht-space-3);
  padding: var(--ht-space-3) var(--ht-space-4);
  border-radius: var(--ht-radius-card);
  background: var(--ht-danger);
  color: var(--ht-on-danger);
  font-size: var(--ht-text-3);
}

/* S-09: taking the photo is the step's main action, so it is a counter-size
 * button, not the browser's file picker; once a photo is taken, uploading it
 * becomes the main action and this turns into the quieter retake. */
.counter-capture {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: var(--ht-hit-counter);
  padding: var(--ht-space-2) var(--ht-space-3);
  border-radius: var(--ht-radius-card);
  background: var(--ht-signal);
  color: var(--ht-on-signal);
  font-family: var(--ht-font-condensed);
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  cursor: pointer;
}

.counter-capture-sources {
  display: grid;
  gap: var(--ht-space-2);
}

.counter-capture--retake {
  background: var(--ht-surface);
  color: var(--ht-ink);
  border: 1px solid var(--ht-ink-muted);
}

.counter-capture:focus-within {
  outline: 3px solid var(--ht-signal);
  outline-offset: 2px;
}

.counter-capture__input {
  position: absolute;
  width: 1px;
  height: 1px;
  opacity: 0;
  overflow: hidden;
}

.counter-capture__preview {
  display: block;
  width: 100%;
  max-height: 50vh;
  object-fit: contain;
  background: var(--ht-surface-sunk);
  border: 1px solid var(--ht-line);
  border-radius: var(--ht-radius-card);
}

/* S-08: the two worklists the counter links to, as full-size touch targets
 * (--ht-hit-counter) instead of two bare links run together. */
.counter-links {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--ht-space-3);
}

/* S-09: identity check, one evidence per block, each action a full-width
 * counter-size control so the Operator cannot hit the wrong one. */
.counter-evidence {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: var(--ht-space-4);
}

.counter-evidence__row {
  display: flex;
  flex-direction: column;
  gap: var(--ht-space-2);
  padding: var(--ht-space-3);
  background: var(--ht-surface);
  border: 1px solid var(--ht-line);
  border-radius: var(--ht-radius-card);
}

.counter-evidence__meta {
  font-family: var(--ht-font-mono);
  font-size: var(--ht-text-2);
}

.counter-evidence__flag {
  display: block;
  color: var(--ht-warn);
  font-family: var(--ht-font-sans);
  font-weight: 600;
}

/* The one main action of a step fills the width, within thumb reach. */
.counter-submit {
  width: 100%;
}

.counter-hint {
  color: var(--ht-ink-muted);
  font-size: var(--ht-text-2);
}

/* S-10: the deposit is cash the Customer has to hand over. */
.counter-deposit {
  font-family: var(--ht-font-mono);
  font-size: var(--ht-text-5);
  font-weight: 600;
}

/* S-12 (#341): the deposit taken and the cash to hand back, read at arm's
 * length like S-10's deposit; the amount to return is the one acted on. */
.counter-settlement {
  display: grid;
  gap: var(--ht-space-2);
  margin: var(--ht-space-3) 0;
}

.counter-settlement div {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: var(--ht-space-3);
}

.counter-settlement dt {
  color: var(--ht-ink-muted);
}

.counter-settlement dd {
  margin: 0;
  font-family: var(--ht-font-mono);
  font-size: var(--ht-text-4);
  font-weight: 600;
}

.counter-settlement__return dd {
  font-size: var(--ht-text-5);
}
</style>
