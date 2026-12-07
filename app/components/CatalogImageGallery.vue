<!-- S-19 catalog images of one AssetType (D-78, supersedes D-56). Changes
  are saved at once, separately from the editor's Save: each file is fitted
  into an 800×800 square in the browser, uploaded straight to R2 through a
  presigned PUT and confirmed by the server before it is shown. The first
  image is the primary one (S-01 card, S-02 main image). Reordering uses
  buttons, not drag and drop, so it works from the keyboard. -->
<script setup lang="ts">
import { sk } from '~/i18n/sk'
import { getErrorCode } from '~/utils/error-code'
import { CatalogImageUnreadableError, MAX_CATALOG_IMAGES, fitCatalogImage } from '~/utils/catalog-image'

export interface CatalogImageView {
  id: string
  url: string
  position: number
  byteSize: number
}

const props = defineProps<{ assetTypeId: number }>()
const emit = defineEmits<{ change: [images: CatalogImageView[]] }>()

const t = sk.adminCatalog.gallery
const base = computed(() => `/api/catalog/asset-types/${props.assetTypeId}/images`)

const images = ref<CatalogImageView[]>([])
const errorCode = ref<string | null>(null)
const busy = ref(false)
const progress = ref<{ done: number; total: number } | null>(null)
const dragOver = ref(false)
const removing = ref<CatalogImageView | null>(null)
const fileInput = ref<HTMLInputElement | null>(null)

const remaining = computed(() => MAX_CATALOG_IMAGES - images.value.length)

function setImages(next: CatalogImageView[]) {
  images.value = next
  emit('change', next)
}

async function load() {
  try {
    images.value = await $fetch<CatalogImageView[]>(base.value)
  } catch (err) {
    errorCode.value = getErrorCode(err) ?? 'UNKNOWN'
  }
}

onMounted(load)

async function uploadOne(file: File) {
  const { blob, contentType } = await fitCatalogImage(file)
  const { catalogImageId, uploadUrl } = await $fetch<{ catalogImageId: string; uploadUrl: string }>(base.value, {
    method: 'POST',
    body: { contentType },
  })
  // Straight to R2 (D-78): the file never passes through the server.
  const put = await fetch(uploadUrl, { method: 'PUT', body: blob, headers: { 'Content-Type': contentType } })
  if (!put.ok) throw Object.assign(new Error('upload'), { data: { code: 'CatalogImageUploadFailed' } })
  const confirmed = await $fetch<CatalogImageView>(`${base.value}/${catalogImageId}/confirm`, { method: 'POST' })
  setImages([...images.value.filter((i) => i.id !== confirmed.id), confirmed])
}

async function addFiles(fileList: FileList | File[] | null) {
  const files = Array.from(fileList ?? []).filter((f) => f.type.startsWith('image/') || /\.hei[cf]$/i.test(f.name))
  if (files.length === 0 || busy.value) return
  errorCode.value = null
  const batch = files.slice(0, Math.max(remaining.value, 0))
  if (batch.length < files.length) errorCode.value = 'CatalogImageLimitReachedError'
  if (batch.length === 0) return

  busy.value = true
  progress.value = { done: 0, total: batch.length }
  try {
    for (const file of batch) {
      try {
        await uploadOne(file)
      } catch (err) {
        errorCode.value =
          err instanceof CatalogImageUnreadableError
            ? 'CatalogImageUnreadable'
            : (getErrorCode(err) ?? 'CatalogImageUploadFailed')
        // A limit or a lost connection stops the batch; a bad file does not.
        if (!(err instanceof CatalogImageUnreadableError)) break
      }
      progress.value = { done: progress.value.done + 1, total: batch.length }
    }
  } finally {
    busy.value = false
    progress.value = null
    if (fileInput.value) fileInput.value.value = ''
  }
}

function onDrop(event: DragEvent) {
  dragOver.value = false
  void addFiles(event.dataTransfer?.files ?? null)
}

async function saveOrder(ids: string[]) {
  errorCode.value = null
  busy.value = true
  try {
    setImages(await $fetch<CatalogImageView[]>(`${base.value}/order`, { method: 'PUT', body: { catalogImageIds: ids } }))
  } catch (err) {
    errorCode.value = getErrorCode(err) ?? 'UNKNOWN'
  } finally {
    busy.value = false
  }
}

function move(index: number, delta: -1 | 1) {
  const target = index + delta
  if (target < 0 || target >= images.value.length) return
  const ids = images.value.map((i) => i.id)
  const [moved] = ids.splice(index, 1)
  ids.splice(target, 0, moved!)
  void saveOrder(ids)
}

function makePrimary(index: number) {
  const ids = images.value.map((i) => i.id)
  const [moved] = ids.splice(index, 1)
  void saveOrder([moved!, ...ids])
}

async function confirmRemove() {
  if (!removing.value) return
  errorCode.value = null
  busy.value = true
  try {
    setImages(await $fetch<CatalogImageView[]>(`${base.value}/${removing.value.id}`, { method: 'DELETE' }))
    removing.value = null
  } catch (err) {
    errorCode.value = getErrorCode(err) ?? 'UNKNOWN'
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <div class="catalog-image-gallery">
    <p class="catalog-image-gallery__note">{{ t.savedImmediately }}</p>
    <AppAlert :code="errorCode" />

    <ol v-if="images.length" class="catalog-image-gallery__list" :aria-label="t.listLabel">
      <li v-for="(image, index) in images" :key="image.id" class="catalog-image-gallery__entry">
        <div class="catalog-image-gallery__frame">
          <img :src="image.url" :alt="t.imageAlt.replace('{position}', String(index + 1))" width="200" height="200" loading="lazy" />
          <span v-if="index === 0" class="catalog-image-gallery__badge">{{ t.primary }}</span>
        </div>
        <div class="catalog-image-gallery__actions">
          <AppButton v-if="index > 0" variant="quiet" :disabled="busy" @click="makePrimary(index)">
            {{ t.makePrimaryAction }}
          </AppButton>
          <div class="catalog-image-gallery__move">
            <AppButton
              variant="quiet"
             
              :disabled="busy || index === 0"
              :aria-label="t.moveEarlierAction"
              @click="move(index, -1)"
            >←</AppButton>
            <AppButton
              variant="quiet"
             
              :disabled="busy || index === images.length - 1"
              :aria-label="t.moveLaterAction"
              @click="move(index, 1)"
            >→</AppButton>
          </div>
          <AppButton variant="danger" :disabled="busy" @click="removing = image">
            {{ t.removeAction }}
          </AppButton>
        </div>
      </li>
    </ol>
    <p v-else class="catalog-image-gallery__empty">{{ t.empty }}</p>

    <div
      v-if="remaining > 0"
      :class="['catalog-image-gallery__drop', { 'catalog-image-gallery__drop--over': dragOver }]"
      @dragover.prevent="dragOver = true"
      @dragleave="dragOver = false"
      @drop.prevent="onDrop"
    >
      <p v-if="progress" role="status">
        {{ t.uploading.replace('{done}', String(progress.done)).replace('{total}', String(progress.total)) }}
      </p>
      <template v-else>
        <p>
          {{ t.dropHint }}
          <AppButton variant="secondary" :disabled="busy" @click="fileInput?.click()">
            {{ t.chooseAction }}
          </AppButton>
        </p>
        <p class="catalog-image-gallery__hint">{{ t.formatsHint.replace('{max}', String(MAX_CATALOG_IMAGES)) }}</p>
      </template>
      <input
        ref="fileInput"
        class="catalog-image-gallery__input"
        type="file"
        accept="image/*,.heic,.heif"
        multiple
        tabindex="-1"
        aria-hidden="true"
        @change="addFiles(($event.target as HTMLInputElement).files)"
      />
    </div>
    <p v-else class="catalog-image-gallery__hint">{{ t.limitReached.replace('{max}', String(MAX_CATALOG_IMAGES)) }}</p>

    <ConfirmAction
      :open="removing !== null"
      :title-text="t.removeAction"
      :body-text="t.removeConfirm"
      :confirm-label="t.removeAction"
      :pending="busy"
      @confirm="confirmRemove"
      @close="removing = null"
    />
  </div>
</template>

<style scoped>
.catalog-image-gallery {
  display: flex;
  flex-direction: column;
  gap: var(--ht-space-4);
}

.catalog-image-gallery__note,
.catalog-image-gallery__hint,
.catalog-image-gallery__empty {
  margin: 0;
  color: var(--ht-ink-muted);
  font-size: var(--ht-text-2);
}

.catalog-image-gallery__list {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(10rem, 1fr));
  gap: var(--ht-space-4);
  margin: 0;
  padding: 0;
  list-style: none;
}

.catalog-image-gallery__entry {
  display: flex;
  flex-direction: column;
  gap: var(--ht-space-2);
}

.catalog-image-gallery__frame {
  position: relative;
  aspect-ratio: 1;
  overflow: hidden;
  border-radius: var(--ht-radius-card);
  background: var(--ht-surface-sunk);
}

.catalog-image-gallery__frame img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: contain;
}

.catalog-image-gallery__badge {
  position: absolute;
  top: var(--ht-space-2);
  left: var(--ht-space-2);
  padding: var(--ht-space-1) var(--ht-space-2);
  border-radius: var(--ht-radius-plate);
  background: var(--ht-signal);
  color: var(--ht-on-signal);
  font-size: var(--ht-text-1);
  font-weight: 600;
}

.catalog-image-gallery__actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--ht-space-2);
}

.catalog-image-gallery__move {
  display: flex;
  gap: var(--ht-space-1);
}

.catalog-image-gallery__drop {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--ht-space-2);
  padding: var(--ht-space-5);
  border: 2px dashed var(--ht-line);
  border-radius: var(--ht-radius-card);
  text-align: center;
}

.catalog-image-gallery__drop p {
  margin: 0;
}

.catalog-image-gallery__drop--over {
  border-color: var(--ht-signal-deep);
  background: color-mix(in srgb, var(--ht-signal) 8%, transparent);
}

.catalog-image-gallery__input {
  display: none;
}
</style>
