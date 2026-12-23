// D-98 (#385): the Visitor's cookie consent. Strictly necessary cookies need
// none (D-42's inventory); everything else waits for a recorded choice here.
//
// One entry per optional category. Adding one — analytics is the next — is
// three steps: a key here, its line in sk.ts `cookieConsent.categories`, and
// a CONSENT_VERSION bump so every Visitor is asked again (a choice made
// before a category existed says nothing about it).
export const OPTIONAL_CONSENT_CATEGORIES = ['maps'] as const
export type ConsentCategory = (typeof OPTIONAL_CONSENT_CATEGORIES)[number]

export const CONSENT_VERSION = 1
export const CONSENT_STORAGE_KEY = 'ht_consent'

export interface ConsentChoice {
  version: number
  // ISO time the Visitor chose — kept with the choice as its evidence.
  decidedAt: string
  categories: Record<ConsentCategory, boolean>
}

export function consentOf(
  categories: Partial<Record<ConsentCategory, boolean>>,
  now: Date = new Date(),
): ConsentChoice {
  const all = Object.fromEntries(
    OPTIONAL_CONSENT_CATEGORIES.map((c) => [c, categories[c] === true]),
  ) as Record<ConsentCategory, boolean>
  return { version: CONSENT_VERSION, decidedAt: now.toISOString(), categories: all }
}

export function consentForAll(granted: boolean, now: Date = new Date()): ConsentChoice {
  return consentOf(Object.fromEntries(OPTIONAL_CONSENT_CATEGORIES.map((c) => [c, granted])), now)
}

// A stored choice counts only if it is from this version and well-formed;
// anything else means "not asked yet", never "granted".
export function parseStoredConsent(raw: string | null): ConsentChoice | null {
  if (!raw) return null
  try {
    const value = JSON.parse(raw) as Partial<ConsentChoice>
    if (value.version !== CONSENT_VERSION || typeof value.decidedAt !== 'string') return null
    if (typeof value.categories !== 'object' || value.categories === null) return null
    const categories = value.categories as Record<string, unknown>
    if (!OPTIONAL_CONSENT_CATEGORIES.every((c) => typeof categories[c] === 'boolean')) return null
    return consentOf(categories as Record<ConsentCategory, boolean>, new Date(value.decidedAt))
  } catch {
    return null
  }
}
