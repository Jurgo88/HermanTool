import type { H3Event } from 'h3'
import { createError } from 'h3'
import { useRuntimeConfig } from '#imports'

// D-73 (4 December 2026): the pilot launches with Reservations paid on
// site only (D-65). Online payment through Stripe stays built and is
// switched on by NUXT_PUBLIC_ONLINE_PAYMENT_ENABLED=true once the
// Tenant's live Stripe account exists (#213). The server decides: the
// browser only hides the choice, every route that would start an online
// payment refuses while the switch is off (D-25).

// Pure, for the tests. Nuxt parses the env value with destr, so "true"
// arrives as a boolean; the string is accepted too, anything else is off.
export function onlinePaymentEnabledFrom(config: { public: { onlinePaymentEnabled?: unknown } }): boolean {
  const value = config.public.onlinePaymentEnabled
  return value === true || value === 'true'
}

export function isOnlinePaymentEnabled(event: H3Event): boolean {
  return onlinePaymentEnabledFrom(useRuntimeConfig(event))
}

export function assertOnlinePaymentEnabled(event: H3Event): void {
  if (isOnlinePaymentEnabled(event)) return
  throw createError({
    statusCode: 409,
    statusMessage: 'Online payment is switched off.',
    data: { code: 'OnlinePaymentDisabledError' },
  })
}
