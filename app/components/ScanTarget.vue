<!-- C-10 (D-45, UI-OQ-1; docs/design/interface-design-foundation.md §3, §5).
  Camera first, typed field as the permanent fallback for a damaged tag, a
  dead camera, or a denied permission. Two decode tiers behind the camera:
  native BarcodeDetector where it exists (Chromium only — hardware-backed,
  costs nothing), jsQR reading the same video frame via canvas everywhere
  else (every WebKit browser, i.e. every browser on iOS, since Apple
  requires all of them to use Safari's engine — confirmed on a real
  iPhone: Chrome for iOS never exposes BarcodeDetector). Emits the same
  `scan` event regardless of which tier decoded it — the caller
  (counter.vue) sends it to POST /api/handover/scan unchanged (FR-17: the
  domain resolves it). -->
<script setup lang="ts">
import jsQR from 'jsqr'

type CameraState = 'idle' | 'requesting' | 'active' | 'denied' | 'unsupported' | 'error'
type DecodeMode = 'native' | 'js'

// D-20: no fallback copy baked in here — every string is a required
// prop, so a caller can't accidentally end up with placeholder text.
withDefaults(
  defineProps<{
    hintText: string
    deniedText: string
    unsupportedText: string
    manualLabel: string
    manualAction: string
    scanningLabel: string
    pending?: boolean
    // S-10 (#377): inside a form that already has its own tag-code field,
    // the camera alone — no second, nested manual form.
    withManual?: boolean
  }>(),
  { pending: false, withManual: true },
)

const emit = defineEmits<{ scan: [tagCode: string] }>()

const cameraState = ref<CameraState>('idle')
const manualCode = ref('')
const videoRef = ref<HTMLVideoElement | null>(null)

let stream: MediaStream | null = null
let detector: BarcodeDetector | null = null
let decodeMode: DecodeMode = 'native'
let rafId: number | null = null

// jsQR decode tier only: a software decoder run every animation frame at
// full camera resolution is the kind of thing that makes an older phone
// noticeably hot — downscaled once per frame instead. Native
// BarcodeDetector is hardware-backed and untouched by this.
const JS_DECODE_MAX_WIDTH = 640
let canvas: HTMLCanvasElement | null = null
let canvasCtx: CanvasRenderingContext2D | null = null

function stopCamera() {
  if (rafId !== null) cancelAnimationFrame(rafId)
  rafId = null
  stream?.getTracks().forEach((track) => track.stop())
  stream = null
}

function decodeJsFrame(): string | null {
  const video = videoRef.value
  if (!video || video.videoWidth === 0) return null
  if (!canvas) {
    canvas = document.createElement('canvas')
    canvasCtx = canvas.getContext('2d', { willReadFrequently: true })
  }
  if (!canvasCtx) return null
  const scale = Math.min(1, JS_DECODE_MAX_WIDTH / video.videoWidth)
  canvas.width = Math.round(video.videoWidth * scale)
  canvas.height = Math.round(video.videoHeight * scale)
  canvasCtx.drawImage(video, 0, 0, canvas.width, canvas.height)
  const frame = canvasCtx.getImageData(0, 0, canvas.width, canvas.height)
  return jsQR(frame.data, frame.width, frame.height)?.data ?? null
}

async function scanLoop() {
  if (!videoRef.value) return
  if (decodeMode === 'native' && detector) {
    try {
      const codes = await detector.detect(videoRef.value)
      if (codes.length > 0) {
        emit('scan', codes[0]!.rawValue)
        stopCamera()
        cameraState.value = 'idle'
        return
      }
    } catch {
      // A frame with nothing decodable throws on some implementations —
      // expected on most frames, not a failure worth surfacing.
    }
  } else {
    const decoded = decodeJsFrame()
    if (decoded) {
      emit('scan', decoded)
      stopCamera()
      cameraState.value = 'idle'
      return
    }
  }
  rafId = requestAnimationFrame(scanLoop)
}

async function startCamera() {
  if (typeof window === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
    cameraState.value = 'unsupported'
    return
  }
  cameraState.value = 'requesting'
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } })
    if (!videoRef.value) throw new Error('video element not mounted')
    videoRef.value.srcObject = stream
    await videoRef.value.play()
    if (window.BarcodeDetector) {
      detector = new window.BarcodeDetector({ formats: ['qr_code'] })
      decodeMode = 'native'
    } else {
      decodeMode = 'js'
    }
    cameraState.value = 'active'
    scanLoop()
  } catch {
    cameraState.value = 'denied'
  }
}

function submitManual() {
  const code = manualCode.value.trim()
  if (!code) return
  emit('scan', code)
  manualCode.value = ''
}

onMounted(startCamera)
onBeforeUnmount(stopCamera)

defineExpose({ retry: startCamera })
</script>

<template>
  <div class="scan-target">
    <div v-if="cameraState === 'active' || cameraState === 'requesting'" class="scan-target__plate">
      <video ref="videoRef" class="scan-target__video" muted playsinline></video>
      <span class="scan-target__corner scan-target__corner--tl"></span>
      <span class="scan-target__corner scan-target__corner--tr"></span>
      <span class="scan-target__corner scan-target__corner--bl"></span>
      <span class="scan-target__corner scan-target__corner--br"></span>
      <span v-if="cameraState === 'active'" class="scan-target__hint">{{ hintText }}</span>
    </div>
    <p v-else-if="cameraState === 'denied'" role="alert">{{ deniedText }}</p>
    <p v-else-if="cameraState === 'unsupported'">{{ unsupportedText }}</p>

    <form v-if="withManual" class="scan-target__manual" @submit.prevent="submitManual">
      <label>
        {{ manualLabel }}
        <input v-model="manualCode" type="text" autocomplete="off" />
      </label>
      <AppButton type="submit" variant="secondary" size="counter" :pending="pending">
        {{ pending ? scanningLabel : manualAction }}
      </AppButton>
    </form>
  </div>
</template>

<style scoped>
.scan-target__plate {
  position: relative;
  border: 2px solid var(--ht-signal);
  border-radius: var(--ht-radius-plate);
  height: 190px;
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--ht-surface-sunk);
}

.scan-target__video {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.scan-target__corner {
  position: absolute;
  width: 26px;
  height: 26px;
  border: 3px solid var(--ht-signal);
}

.scan-target__corner--tl {
  top: 10px;
  left: 10px;
  border-right: 0;
  border-bottom: 0;
}

.scan-target__corner--tr {
  top: 10px;
  right: 10px;
  border-left: 0;
  border-bottom: 0;
}

.scan-target__corner--bl {
  bottom: 10px;
  left: 10px;
  border-right: 0;
  border-top: 0;
}

.scan-target__corner--br {
  bottom: 10px;
  right: 10px;
  border-left: 0;
  border-top: 0;
}

.scan-target__hint {
  position: relative;
  font-family: var(--ht-font-condensed);
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  font-size: var(--ht-text-3);
  color: #fff;
  text-shadow: 0 1px 3px rgb(0 0 0 / 60%);
}

.scan-target__manual {
  display: flex;
  align-items: flex-end;
  gap: var(--ht-space-3);
  margin-top: var(--ht-space-3);
}
</style>
