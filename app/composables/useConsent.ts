// D-98 (#385): the Visitor's cookie consent, shared by the banner, the
// footer's „Nastavenia cookies“ and anything that loads a third party
// (the Google map, D-97; analytics later). Kept in this browser's
// localStorage by app/plugins/consent.client.ts; null until chosen.
import { consentForAll, consentOf, type ConsentCategory, type ConsentChoice } from '~/utils/consent'

export function useConsent() {
  const choice = useState<ConsentChoice | null>('consentChoice', () => null)
  // False until the stored choice has been read after hydration, so the
  // banner does not flash for a Visitor who has already chosen.
  const restored = useState('consentRestored', () => false)
  const settingsOpen = useState('consentSettingsOpen', () => false)

  const needsChoice = computed(() => restored.value && choice.value === null)

  function allows(category: ConsentCategory): boolean {
    return choice.value?.categories[category] === true
  }

  function acceptAll() {
    choice.value = consentForAll(true)
    settingsOpen.value = false
  }

  function rejectAll() {
    choice.value = consentForAll(false)
    settingsOpen.value = false
  }

  function save(categories: Partial<Record<ConsentCategory, boolean>>) {
    choice.value = consentOf(categories)
    settingsOpen.value = false
  }

  // One category granted on the spot — the Visitor pressed „Zobraziť mapu“ —
  // keeping whatever else was chosen.
  function grant(category: ConsentCategory) {
    choice.value = consentOf({ ...(choice.value?.categories ?? {}), [category]: true })
  }

  function openSettings() {
    settingsOpen.value = true
  }

  return {
    choice,
    restored,
    settingsOpen,
    needsChoice,
    allows,
    acceptAll,
    rejectAll,
    save,
    grant,
    openSettings,
  }
}
