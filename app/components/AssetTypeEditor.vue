<!-- S-19 AssetType editor (FR-37; D-54, D-55, D-57, D-78). Edits a copy
  and emits the PATCH body; the page sends it and owns the four states.
  Prices are entered in euros and sent in minor units with their currency
  (D-21). Photographs are uploaded in their own section (D-78) and saved at
  once, outside the PATCH body; the editor only relays the change. Becoming an Accessory hides the AssetType from S-01, and the
  form says so before saving. -->
<script setup lang="ts">
import { sk } from '~/i18n/sk'
import type { CatalogImageView } from '~/components/CatalogImageGallery.vue'

export type EditorPart = 'essentials' | 'description' | 'content' | 'photos' | 'related'

export interface EditableAssetType {
  id: number
  name: string
  description: string
  dayRate: { amount: number; currency: string }
  depositAmount: { amount: number; currency: string }
  powerSourceId: number | null
  useAreaIds: number[]
  specifications: { label: string; value: string }[]
  includedContents: string
  handlingNotice: string
  // D-78: the primary image's same-origin URL, null without one.
  imageUrl: string | null
  principalIds: number[]
  // D-62: symmetric links, read from either side.
  compatibleIds: number[]
}

const props = defineProps<{
  assetType: EditableAssetType
  powerSources: { id: number; label: string }[]
  useAreas: { id: number; label: string }[]
  // AssetTypes that may be a principal: not this one, not an Accessory.
  principalCandidates: { id: number; name: string }[]
  // D-62: AssetTypes that may be linked as compatible — standalone ones,
  // not this one. Defaults to principalCandidates, which is the same set.
  compatibleCandidates?: { id: number; name: string }[]
  // D-91 (#353 follow-up): the Náradie detail shows the editor one part per
  // page tab — basics (name, description, classification, content), price
  // (day rate and deposit) or photos. Unset: the editor's own section tabs.
  part?: EditorPart
  // D-93: several editors on one page (one per card) need their own form ids.
  formId?: string
}>()

const emit = defineEmits<{
  save: [body: Record<string, unknown>]
  'dirty-change': [dirty: boolean]
  // D-78: the images were changed and are already saved.
  'images-change': [images: CatalogImageView[]]
  // D-91: with `part`, a save that fails validation names the page tab to open.
  'invalid-part': [part: EditorPart]
}>()

const toEuros = (amount: number) => (amount / 100).toFixed(2)
// Vue's v-model turns a type="number" input's value into a number once the
// Operator edits it, so a price field holds a string (as loaded) or a number
// (as edited) — the same reading catalog.vue's price table already does.
type EurosInput = string | number
const toMinorUnits = (euros: EurosInput) => Math.round(Number(euros) * 100)
const sameEuros = (a: EurosInput, b: EurosInput) => toMinorUnits(a) === toMinorUnits(b)
// Whole euros or euro cents, at most two decimals: 12, 12.3, 12.30. Checked on
// the text — `amount * 100` is not exact in floating point (1.15 * 100 =
// 114.99999999999999) and wrongly refused such prices.
const eurosPattern = /^\d+(\.\d{1,2})?$/

const initialForm = {
  name: props.assetType.name,
  description: props.assetType.description,
  dayRateEuros: toEuros(props.assetType.dayRate.amount),
  depositEuros: toEuros(props.assetType.depositAmount.amount),
  powerSourceId: props.assetType.powerSourceId,
  useAreaIds: [...props.assetType.useAreaIds],
  specifications: props.assetType.specifications.map((spec) => ({ ...spec })),
  includedContents: props.assetType.includedContents,
  handlingNotice: props.assetType.handlingNotice,
  principalIds: [...props.assetType.principalIds],
  compatibleIds: [...(props.assetType.compatibleIds ?? [])],
}

const form = reactive<
  Omit<typeof initialForm, 'dayRateEuros' | 'depositEuros'> & {
    dayRateEuros: EurosInput
    depositEuros: EurosInput
  }
>({
  ...initialForm,
  useAreaIds: [...initialForm.useAreaIds],
  specifications: initialForm.specifications.map((specification) => ({ ...specification })),
  principalIds: [...initialForm.principalIds],
  compatibleIds: [...initialForm.compatibleIds],
})

type EditorSection = 'basics' | 'classification' | 'content' | 'image'

const editorSections = computed(() => [
  { id: 'basics' as const, label: sk.adminCatalog.editorSections.basics },
  { id: 'classification' as const, label: sk.adminCatalog.editorSections.classification },
  { id: 'content' as const, label: sk.adminCatalog.editorSections.content },
  { id: 'image' as const, label: sk.adminCatalog.editorSections.image },
])
const activeSection = ref<EditorSection>('basics')

// D-91: with `part` set, which sections and fields show.
// D-93: the Náradie detail shows the editor as cards, each a part with its
// own save — essentials (name and prices), description (with classification),
// content, photos, related. Without `part`, the editor's own section tabs.
const showsSection = (section: EditorSection) => {
  if (!props.part) return activeSection.value === section
  switch (props.part) {
    case 'essentials':
      return section === 'basics'
    case 'description':
      return section === 'basics' || section === 'classification'
    case 'content':
      return section === 'content'
    case 'photos':
      return section === 'image'
    case 'related':
      return section === 'classification'
  }
}
const showsName = computed(() => !props.part || props.part === 'essentials')
const showsDescription = computed(() => !props.part || props.part === 'description')
const showsPriceFields = computed(() => !props.part || props.part === 'essentials')
const showsRelatedPickers = computed(() => !props.part || props.part === 'related')
const showsClassificationFields = computed(() => !props.part || props.part === 'description')
const formDomId = computed(() => props.formId ?? 'asset-type-editor-form')
const principalSearch = ref('')

const fold = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()

// D-93: with dozens of tools, the pickers show what is chosen, and other
// tools only as the Operator types — never the whole catalog as checkboxes.
const PICKER_MATCHES = 12
const filteredPrincipalCandidates = computed(() => {
  const query = fold(principalSearch.value.trim())
  if (!query) {
    return props.principalCandidates.filter((candidate) => form.principalIds.includes(candidate.id))
  }
  return props.principalCandidates
    .filter((candidate) => fold(candidate.name).includes(query))
    .slice(0, PICKER_MATCHES)
})

const compatibleSearch = ref('')
const compatibleCandidateList = computed(
  () => props.compatibleCandidates ?? props.principalCandidates,
)
const filteredCompatibleCandidates = computed(() => {
  const query = fold(compatibleSearch.value.trim())
  if (!query) {
    return compatibleCandidateList.value.filter((candidate) =>
      form.compatibleIds.includes(candidate.id),
    )
  }
  return compatibleCandidateList.value
    .filter((candidate) => fold(candidate.name).includes(query))
    .slice(0, PICKER_MATCHES)
})

function selectSection(section: EditorSection) {
  activeSection.value = section
}

function onSectionKeydown(event: KeyboardEvent, current: EditorSection) {
  const currentIndex = editorSections.value.findIndex((section) => section.id === current)
  let next: EditorSection | undefined

  if (event.key === 'ArrowRight') {
    next = editorSections.value[(currentIndex + 1) % editorSections.value.length]?.id
  } else if (event.key === 'ArrowLeft') {
    next =
      editorSections.value[
        (currentIndex - 1 + editorSections.value.length) % editorSections.value.length
      ]?.id
  } else if (event.key === 'Home') {
    next = editorSections.value[0]?.id
  } else if (event.key === 'End') {
    next = editorSections.value[editorSections.value.length - 1]?.id
  }

  if (next) {
    event.preventDefault()
    activeSection.value = next
    nextTick(() => document.getElementById(`asset-type-editor-tab-${next}`)?.focus())
  }
}

const isDirty = computed(
  () =>
    form.name !== initialForm.name ||
    form.description !== initialForm.description ||
    !sameEuros(form.dayRateEuros, initialForm.dayRateEuros) ||
    !sameEuros(form.depositEuros, initialForm.depositEuros) ||
    form.powerSourceId !== initialForm.powerSourceId ||
    JSON.stringify(form.useAreaIds) !== JSON.stringify(initialForm.useAreaIds) ||
    JSON.stringify(form.specifications) !== JSON.stringify(initialForm.specifications) ||
    form.includedContents !== initialForm.includedContents ||
    form.handlingNotice !== initialForm.handlingNotice ||
    JSON.stringify(form.principalIds) !== JSON.stringify(initialForm.principalIds) ||
    JSON.stringify([...form.compatibleIds].sort()) !==
      JSON.stringify([...initialForm.compatibleIds].sort()),
)

watch(isDirty, (dirty) => emit('dirty-change', dirty), { immediate: true })

function addSpecification() {
  form.specifications.push({ label: '', value: '' })
}

function removeSpecification(index: number) {
  form.specifications.splice(index, 1)
}

function moveSpecification(index: number, delta: -1 | 1) {
  const target = index + delta
  if (target < 0 || target >= form.specifications.length) return
  const [moved] = form.specifications.splice(index, 1)
  form.specifications.splice(target, 0, moved!)
}

function isValidPrice(value: EurosInput) {
  return eurosPattern.test(String(value).trim())
}

function save() {
  const invalidSection: EditorSection | null =
    !form.name || !isValidPrice(form.dayRateEuros) || !isValidPrice(form.depositEuros)
      ? 'basics'
      : form.specifications.some((specification) => !specification.label || !specification.value)
        ? 'content'
        : null

  if (invalidSection) {
    activeSection.value = invalidSection
    if (props.part) emit('invalid-part', invalidSection === 'content' ? 'content' : 'essentials')
    nextTick(() => {
      const formElement = document.getElementById(formDomId.value)
      formElement
        ?.querySelector<HTMLInputElement | HTMLTextAreaElement>(':invalid')
        ?.reportValidity()
    })
    return
  }

  emit('save', {
    name: form.name,
    description: form.description,
    dayRate: { amount: toMinorUnits(form.dayRateEuros), currency: 'EUR' },
    depositAmount: { amount: toMinorUnits(form.depositEuros), currency: 'EUR' },
    powerSourceId: form.powerSourceId,
    useAreaIds: form.useAreaIds,
    specifications: form.specifications,
    includedContents: form.includedContents,
    handlingNotice: form.handlingNotice,
    principalIds: form.principalIds,
    // An Accessory takes part in no compatibility link (D-62), so becoming
    // one clears them in the same save.
    compatibleIds: form.principalIds.length > 0 ? [] : form.compatibleIds,
  })
}
</script>

<template>
  <form
    :id="formDomId"
    class="asset-type-editor"
    :class="{ 'asset-type-editor--parts': part }"
    novalidate
    @submit.prevent="save"
  >
    <p v-if="!part" class="asset-type-editor__intro">{{ sk.adminCatalog.editorIntro }}</p>

    <div
      v-if="!part"
      class="asset-type-editor__tabs"
      role="tablist"
      :aria-label="sk.adminCatalog.editorTabsLabel"
    >
      <button
        v-for="section in editorSections"
        :id="`asset-type-editor-tab-${section.id}`"
        :key="section.id"
        type="button"
        role="tab"
        class="asset-type-editor__tab"
        :aria-controls="`asset-type-editor-panel-${section.id}`"
        :aria-selected="activeSection === section.id"
        :tabindex="activeSection === section.id ? 0 : -1"
        @click="selectSection(section.id)"
        @keydown="onSectionKeydown($event, section.id)"
      >
        {{ section.label }}
      </button>
    </div>

    <section
      v-show="showsSection('basics')"
      id="asset-type-editor-panel-basics"
      class="asset-type-editor__panel"
      :role="part ? undefined : 'tabpanel'"
      :aria-labelledby="part ? undefined : 'asset-type-editor-tab-basics'"
      :tabindex="part ? undefined : 0"
    >
      <div class="asset-type-editor__panel-heading">
        <span class="asset-type-editor__panel-mark" aria-hidden="true">01</span>
        <div>
          <h3>{{ sk.adminCatalog.sectionBasics }}</h3>
          <p>{{ sk.adminCatalog.editorSectionHints.basics }}</p>
        </div>
      </div>
      <fieldset class="asset-type-editor__fields">
        <template v-if="showsName">
          <AppField :label="sk.adminCatalog.fieldName">
            <template #default="slotProps">
              <input
                :id="slotProps.id"
                v-model="form.name"
                name="asset-type-name"
                type="text"
                required
              />
            </template>
          </AppField>
        </template>
        <AppField v-if="showsDescription" :label="sk.adminCatalog.fieldDescription">
          <template #default="slotProps">
            <textarea :id="slotProps.id" v-model="form.description" rows="4" />
          </template>
        </AppField>
        <div v-show="showsPriceFields" class="asset-type-editor__price-fields">
          <AppField :label="sk.adminCatalog.fieldDayRate">
            <template #default="slotProps">
              <input
                :id="slotProps.id"
                v-model="form.dayRateEuros"
                type="number"
                min="0"
                step="0.01"
                required
              />
            </template>
          </AppField>
          <AppField :label="sk.adminCatalog.fieldDeposit">
            <template #default="slotProps">
              <input
                :id="slotProps.id"
                v-model="form.depositEuros"
                type="number"
                min="0"
                step="0.01"
                required
              />
            </template>
          </AppField>
        </div>
      </fieldset>
    </section>

    <section
      v-show="showsSection('classification')"
      id="asset-type-editor-panel-classification"
      class="asset-type-editor__panel"
      :role="part ? undefined : 'tabpanel'"
      :aria-labelledby="part ? undefined : 'asset-type-editor-tab-classification'"
      :tabindex="part ? undefined : 0"
    >
      <div v-show="showsClassificationFields" class="asset-type-editor__panel-heading">
        <span class="asset-type-editor__panel-mark" aria-hidden="true">02</span>
        <div>
          <h3>{{ sk.adminCatalog.sectionClassification }}</h3>
          <p>{{ sk.adminCatalog.editorSectionHints.classification }}</p>
        </div>
      </div>
      <div v-show="showsClassificationFields" class="asset-type-editor__card">
        <AppField :label="sk.adminCatalog.fieldPowerSource">
          <template #default="slotProps">
            <select :id="slotProps.id" v-model="form.powerSourceId">
              <option :value="null">{{ sk.adminCatalog.noPowerSource }}</option>
              <option v-for="option in powerSources" :key="option.id" :value="option.id">
                {{ option.label }}
              </option>
            </select>
          </template>
        </AppField>
        <div
          class="asset-type-editor__checks"
          role="group"
          :aria-label="sk.adminCatalog.fieldUseAreas"
        >
          <span class="asset-type-editor__group-label">{{ sk.adminCatalog.fieldUseAreas }}</span>
          <label v-for="option in useAreas" :key="option.id">
            <input v-model="form.useAreaIds" type="checkbox" :value="option.id" />
            {{ option.label }}
          </label>
        </div>
      </div>
      <div
        v-show="showsRelatedPickers"
        class="asset-type-editor__card asset-type-editor__accessory"
      >
        <div class="asset-type-editor__panel-heading">
          <span class="asset-type-editor__panel-mark" aria-hidden="true">+</span>
          <div>
            <h3>{{ sk.adminCatalog.sectionAccessory }}</h3>
            <p>{{ sk.adminCatalog.accessoryOfLabel }}</p>
          </div>
        </div>

        <div v-if="principalCandidates.length > 0" class="asset-type-editor__accessory-toolbar">
          <AppField :label="sk.adminCatalog.accessorySearchLabel">
            <template #default="slotProps">
              <input
                :id="slotProps.id"
                v-model="principalSearch"
                type="search"
                autocomplete="off"
              />
            </template>
          </AppField>
          <span class="asset-type-editor__selected-count" role="status" aria-live="polite">
            {{
              sk.adminCatalog.accessorySelectedCount.replace(
                '{count}',
                String(form.principalIds.length),
              )
            }}
          </span>
        </div>

        <p v-if="principalCandidates.length === 0" class="asset-type-editor__accessory-empty">
          {{ sk.adminCatalog.accessoryCandidatesEmpty }}
        </p>
        <p
          v-else-if="filteredPrincipalCandidates.length === 0"
          class="asset-type-editor__accessory-empty"
          role="status"
        >
          {{
            principalSearch.trim()
              ? sk.adminCatalog.accessorySearchEmpty
              : sk.adminCatalog.pickerTypeHint
          }}
        </p>
        <div
          v-else
          class="asset-type-editor__checks asset-type-editor__checks--accessories"
          role="group"
          :aria-label="sk.adminCatalog.accessoryOfLabel"
        >
          <label
            v-for="candidate in filteredPrincipalCandidates"
            :key="candidate.id"
            class="asset-type-editor__accessory-option"
            :class="{
              'asset-type-editor__accessory-option--selected': form.principalIds.includes(
                candidate.id,
              ),
            }"
          >
            <input
              v-model="form.principalIds"
              class="asset-type-editor__accessory-checkbox"
              type="checkbox"
              :value="candidate.id"
            />
            <span class="asset-type-editor__accessory-name">{{ candidate.name }}</span>
          </label>
        </div>
        <AppAlert
          v-if="form.principalIds.length > 0"
          variant="info"
          :message="sk.adminCatalog.accessoryOfHint"
        />
      </div>
      <div
        v-show="showsRelatedPickers"
        class="asset-type-editor__card asset-type-editor__accessory"
      >
        <div class="asset-type-editor__panel-heading">
          <span class="asset-type-editor__panel-mark" aria-hidden="true">≈</span>
          <div>
            <h3>{{ sk.adminCatalog.sectionCompatible }}</h3>
            <p>{{ sk.adminCatalog.compatibleLabel }}</p>
          </div>
        </div>

        <p v-if="form.principalIds.length > 0" class="asset-type-editor__accessory-empty">
          {{ sk.adminCatalog.compatibleUnavailableForAccessory }}
        </p>
        <template v-else>
          <div
            v-if="compatibleCandidateList.length > 0"
            class="asset-type-editor__accessory-toolbar"
          >
            <AppField :label="sk.adminCatalog.compatibleSearchLabel">
              <template #default="slotProps">
                <input
                  :id="slotProps.id"
                  v-model="compatibleSearch"
                  type="search"
                  autocomplete="off"
                />
              </template>
            </AppField>
            <span class="asset-type-editor__selected-count" role="status" aria-live="polite">
              {{
                sk.adminCatalog.compatibleSelectedCount.replace(
                  '{count}',
                  String(form.compatibleIds.length),
                )
              }}
            </span>
          </div>

          <p v-if="compatibleCandidateList.length === 0" class="asset-type-editor__accessory-empty">
            {{ sk.adminCatalog.compatibleCandidatesEmpty }}
          </p>
          <p
            v-else-if="filteredCompatibleCandidates.length === 0"
            class="asset-type-editor__accessory-empty"
            role="status"
          >
            {{
              compatibleSearch.trim()
                ? sk.adminCatalog.compatibleSearchEmpty
                : sk.adminCatalog.pickerTypeHint
            }}
          </p>
          <div
            v-else
            class="asset-type-editor__checks asset-type-editor__checks--accessories"
            role="group"
            :aria-label="sk.adminCatalog.compatibleLabel"
          >
            <label
              v-for="candidate in filteredCompatibleCandidates"
              :key="candidate.id"
              class="asset-type-editor__accessory-option"
              :class="{
                'asset-type-editor__accessory-option--selected': form.compatibleIds.includes(
                  candidate.id,
                ),
              }"
            >
              <input
                v-model="form.compatibleIds"
                class="asset-type-editor__accessory-checkbox"
                type="checkbox"
                :value="candidate.id"
              />
              <span class="asset-type-editor__accessory-name">{{ candidate.name }}</span>
            </label>
          </div>
          <AppAlert
            v-if="form.compatibleIds.length > 0"
            variant="info"
            :message="sk.adminCatalog.compatibleHint"
          />
        </template>
      </div>
    </section>

    <section
      v-show="showsSection('content')"
      id="asset-type-editor-panel-content"
      class="asset-type-editor__panel"
      :role="part ? undefined : 'tabpanel'"
      :aria-labelledby="part ? undefined : 'asset-type-editor-tab-content'"
      :tabindex="part ? undefined : 0"
    >
      <div class="asset-type-editor__panel-heading">
        <span class="asset-type-editor__panel-mark" aria-hidden="true">03</span>
        <div>
          <h3>{{ sk.adminCatalog.sectionContent }}</h3>
          <p>{{ sk.adminCatalog.editorSectionHints.content }}</p>
        </div>
      </div>
      <div class="asset-type-editor__card">
        <AppField :label="sk.adminCatalog.fieldIncludedContents">
          <template #default="slotProps">
            <input :id="slotProps.id" v-model="form.includedContents" type="text" />
          </template>
        </AppField>
        <AppField :label="sk.adminCatalog.fieldHandlingNotice">
          <template #default="slotProps">
            <input :id="slotProps.id" v-model="form.handlingNotice" type="text" />
          </template>
        </AppField>
      </div>
      <div class="asset-type-editor__card">
        <div class="asset-type-editor__panel-heading asset-type-editor__panel-heading--compact">
          <div>
            <h3>{{ sk.adminCatalog.specificationsHeading }}</h3>
            <p>{{ sk.adminCatalog.editorSpecificationsHint }}</p>
          </div>
        </div>
        <div
          v-for="(spec, index) in form.specifications"
          :key="index"
          class="asset-type-editor__spec"
        >
          <AppField :label="sk.adminCatalog.specificationLabel">
            <template #default="slotProps">
              <input :id="slotProps.id" v-model="spec.label" type="text" required />
            </template>
          </AppField>
          <AppField :label="sk.adminCatalog.specificationValue">
            <template #default="slotProps">
              <input :id="slotProps.id" v-model="spec.value" type="text" required />
            </template>
          </AppField>
          <div class="asset-type-editor__spec-actions">
            <button
              type="button"
              class="asset-type-editor__spec-move"
              :aria-label="sk.adminCatalog.moveUpAction"
              :title="sk.adminCatalog.moveUpAction"
              :disabled="index === 0"
              @click="moveSpecification(index, -1)"
            >
              <span aria-hidden="true">{{ sk.adminClassification.moveUpGlyph }}</span>
            </button>
            <button
              type="button"
              class="asset-type-editor__spec-move"
              :aria-label="sk.adminCatalog.moveDownAction"
              :title="sk.adminCatalog.moveDownAction"
              :disabled="index === form.specifications.length - 1"
              @click="moveSpecification(index, 1)"
            >
              <span aria-hidden="true">{{ sk.adminClassification.moveDownGlyph }}</span>
            </button>
            <AppButton variant="quiet" @click="removeSpecification(index)">
              {{ sk.adminCatalog.removeSpecificationAction }}
            </AppButton>
          </div>
        </div>
        <AppButton variant="secondary" @click="addSpecification">{{
          sk.adminCatalog.addSpecificationAction
        }}</AppButton>
      </div>
    </section>

    <section
      v-show="showsSection('image')"
      id="asset-type-editor-panel-image"
      class="asset-type-editor__panel"
      :role="part ? undefined : 'tabpanel'"
      :aria-labelledby="part ? undefined : 'asset-type-editor-tab-image'"
      :tabindex="part ? undefined : 0"
    >
      <div class="asset-type-editor__panel-heading">
        <span class="asset-type-editor__panel-mark" aria-hidden="true">04</span>
        <div>
          <h3>{{ sk.adminCatalog.sectionImage }}</h3>
          <p>{{ sk.adminCatalog.editorSectionHints.image }}</p>
        </div>
      </div>
      <CatalogImageGallery :asset-type-id="assetType.id" @change="emit('images-change', $event)" />
    </section>
  </form>
</template>

<style scoped>
.asset-type-editor {
  display: flex;
  flex-direction: column;
  gap: var(--ht-space-5);
}

.asset-type-editor__intro {
  margin: 0;
  padding: var(--ht-space-3) var(--ht-space-4);
  border-left: var(--ht-space-1) solid var(--ht-signal);
  border-radius: var(--ht-radius-plate);
  background: var(--ht-surface);
  color: var(--ht-ink-muted);
}

.asset-type-editor__tabs {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: var(--ht-space-2);
}

.asset-type-editor__tab {
  min-height: var(--ht-hit-min);
  padding: var(--ht-space-2) var(--ht-space-3);
  border: var(--ht-line-width) solid var(--ht-line);
  border-radius: var(--ht-radius-card);
  background: var(--ht-surface);
  color: var(--ht-ink-muted);
  font-family: var(--ht-font-condensed);
  font-size: var(--ht-text-2);
  font-weight: 600;
  text-align: left;
  cursor: pointer;
  transition:
    color var(--ht-motion),
    background-color var(--ht-motion),
    border-color var(--ht-motion),
    box-shadow var(--ht-motion);
}

.asset-type-editor__tab[aria-selected='true'] {
  border-color: var(--ht-ink);
  background: var(--ht-ink);
  color: var(--ht-paper);
  box-shadow: inset 0 calc(var(--ht-space-1) * -1) 0 var(--ht-signal);
}

.asset-type-editor__tab:focus-visible,
.asset-type-editor__panel:focus-visible {
  outline: var(--ht-focus-ring-width) solid var(--ht-signal-deep);
  outline-offset: var(--ht-focus-ring-offset);
}

.asset-type-editor__panel {
  display: flex;
  flex-direction: column;
  gap: var(--ht-space-4);
}

/* D-93: as a card, the card names the part — the editor's own section
 * headings and numbers give way; headings inside a section's cards stay. */
.asset-type-editor--parts > section > .asset-type-editor__panel-heading {
  display: none;
}

.asset-type-editor--parts > section {
  gap: var(--ht-space-4);
}

.asset-type-editor--parts .asset-type-editor__panel-mark {
  display: none;
}

.asset-type-editor--parts .asset-type-editor__fields {
  padding: 0;
  border: 0;
  background: transparent;
}

.asset-type-editor--parts .asset-type-editor__card {
  padding: 0;
  border: 0;
  background: transparent;
  box-shadow: none;
}

.asset-type-editor__panel-heading {
  display: flex;
  align-items: center;
  gap: var(--ht-space-3);
}

.asset-type-editor__panel-heading h3 {
  margin: 0;
  font-size: var(--ht-text-4);
}

.asset-type-editor__panel-heading p {
  margin: var(--ht-space-1) 0 0;
  color: var(--ht-ink-muted);
  font-size: var(--ht-text-2);
}

.asset-type-editor__panel-heading--compact {
  margin-bottom: var(--ht-space-3);
}

.asset-type-editor__panel-mark {
  flex: none;
  display: grid;
  place-items: center;
  width: var(--ht-space-6);
  height: var(--ht-space-6);
  border-radius: var(--ht-radius-card);
  background: var(--ht-signal);
  color: var(--ht-on-signal);
  font-family: var(--ht-font-mono);
  font-size: var(--ht-text-2);
  font-weight: 600;
}

.asset-type-editor__fields,
.asset-type-editor__card {
  min-width: 0;
  border: var(--ht-line-width) solid var(--ht-line);
  border-radius: var(--ht-radius-card);
  padding: var(--ht-space-4);
  background: var(--ht-surface);
}

.asset-type-editor__fields {
  min-inline-size: 0;
  margin: 0;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0 var(--ht-space-4);
}

.asset-type-editor__fields > :nth-child(1),
.asset-type-editor__fields > :nth-child(2),
.asset-type-editor__price-fields {
  grid-column: 1 / -1;
}

.asset-type-editor__price-fields {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0 var(--ht-space-4);
}

.asset-type-editor__card {
  display: flex;
  flex-direction: column;
  gap: var(--ht-space-3);
}

.asset-type-editor__group-label {
  font-family: var(--ht-font-condensed);
  font-weight: 600;
  font-size: var(--ht-text-2);
}

.asset-type-editor__checks {
  display: flex;
  flex-wrap: wrap;
  gap: var(--ht-space-2) var(--ht-space-4);
  align-items: center;
}

.asset-type-editor__checks label {
  display: inline-flex;
  gap: var(--ht-space-1);
  align-items: center;
  min-height: var(--ht-hit-min);
}

.asset-type-editor__accessory-toolbar {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  gap: var(--ht-space-3);
}

.asset-type-editor__accessory-toolbar :deep(.app-field) {
  margin-bottom: 0;
}

.asset-type-editor__selected-count {
  color: var(--ht-ink-muted);
  font-size: var(--ht-text-2);
  font-weight: 600;
  white-space: nowrap;
}

.asset-type-editor__checks--accessories {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--ht-space-2);
  align-items: stretch;
}

.asset-type-editor__accessory-option {
  grid-template-columns: var(--ht-control-check-size) minmax(0, 1fr);
  align-content: center;
  min-width: 0;
  min-height: var(--ht-hit-min);
  padding: var(--ht-space-2) var(--ht-space-3);
  border: var(--ht-line-width) solid var(--ht-line);
  border-radius: var(--ht-radius-card);
  background: var(--ht-paper);
  color: var(--ht-ink);
  font-size: var(--ht-text-3);
  cursor: pointer;
  transition:
    border-color var(--ht-motion),
    background-color var(--ht-motion),
    box-shadow var(--ht-motion);
}

.asset-type-editor__checks--accessories .asset-type-editor__accessory-option {
  display: grid;
  gap: var(--ht-space-3);
}

.asset-type-editor__accessory-option:hover {
  border-color: var(--ht-line-strong);
  background: var(--ht-surface-sunk);
}

.asset-type-editor__accessory-option--selected {
  border-color: var(--ht-signal-deep);
  background: var(--ht-surface-sunk);
  box-shadow: inset var(--ht-space-1) 0 0 var(--ht-signal);
}

.asset-type-editor__accessory-option:focus-within {
  outline: var(--ht-focus-ring-width) solid var(--ht-signal-deep);
  outline-offset: var(--ht-focus-ring-offset);
}

.asset-type-editor__accessory-checkbox {
  width: var(--ht-control-check-size);
  height: var(--ht-control-check-size);
  margin: 0;
  accent-color: var(--ht-signal-deep);
}

.asset-type-editor__accessory-name {
  min-width: 0;
  overflow-wrap: anywhere;
  font-weight: 600;
}

.asset-type-editor__accessory-empty {
  margin: 0;
  padding: var(--ht-space-4);
  border: var(--ht-line-width) dashed var(--ht-line-strong);
  border-radius: var(--ht-radius-card);
  color: var(--ht-ink-muted);
  text-align: center;
}

.asset-type-editor__spec {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) auto;
  align-items: end;
  gap: var(--ht-space-2);
  padding-top: var(--ht-space-3);
  border-top: var(--ht-line-width) solid var(--ht-line);
}

.asset-type-editor__spec-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--ht-space-1);
}

.asset-type-editor__spec :deep(.app-field) {
  margin-bottom: 0;
}

.asset-type-editor__spec-move {
  display: inline-grid;
  place-items: center;
  width: var(--ht-hit-min);
  height: var(--ht-hit-min);
  padding: 0;
  border: var(--ht-line-width) solid var(--ht-line-strong);
  border-radius: var(--ht-radius-card);
  background: var(--ht-surface);
  color: var(--ht-ink);
  font-family: var(--ht-font-sans);
  font-size: var(--ht-text-4);
  font-weight: 600;
  cursor: pointer;
}

.asset-type-editor__spec-move:hover:not(:disabled) {
  background: var(--ht-surface-sunk);
}

.asset-type-editor__spec-move:disabled {
  color: var(--ht-ink-muted);
  opacity: 0.45;
  cursor: not-allowed;
}

.asset-type-editor__spec-move:focus-visible {
  outline: var(--ht-focus-ring-width) solid var(--ht-signal-deep);
  outline-offset: var(--ht-focus-ring-offset);
}

@media (max-width: 719px) {
  .asset-type-editor__tabs {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .asset-type-editor__fields,
  .asset-type-editor__price-fields,
  .asset-type-editor__checks--accessories {
    grid-template-columns: minmax(0, 1fr);
  }

  .asset-type-editor__accessory-toolbar {
    grid-template-columns: minmax(0, 1fr);
    align-items: start;
  }

  .asset-type-editor__spec {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .asset-type-editor__spec-actions {
    grid-column: 1 / -1;
    justify-content: flex-end;
  }
}

@media (prefers-reduced-motion: reduce) {
  .asset-type-editor__tab,
  .asset-type-editor__accessory-option {
    transition: none;
  }
}
</style>
