// D-98 (#385): keeps the Visitor's cookie choice in this browser's
// localStorage (strictly necessary: it is the record of the choice itself).
// Read after hydration, like the Reservation draft. Without storage the
// choice lives as long as the page and the banner asks again next time.
import { CONSENT_STORAGE_KEY, parseStoredConsent } from '~/utils/consent'

export default defineNuxtPlugin((nuxtApp) => {
  const { choice, restored } = useConsent()

  nuxtApp.hook('app:mounted', () => {
    try {
      choice.value ??= parseStoredConsent(localStorage.getItem(CONSENT_STORAGE_KEY))
    } catch {
      // No storage: nothing to restore.
    }
    restored.value = true

    watch(
      choice,
      (value) => {
        try {
          if (value === null) localStorage.removeItem(CONSENT_STORAGE_KEY)
          else localStorage.setItem(CONSENT_STORAGE_KEY, JSON.stringify(value))
        } catch {
          // No storage: the choice lasts as long as the page.
        }
      },
      { deep: true, flush: 'sync' },
    )
  })
})
