// D-73: the online-payment switch is off unless set explicitly.
import { describe, expect, it, vi } from 'vitest'

vi.mock('#imports', () => ({ useRuntimeConfig: () => ({ public: {} }) }))

const { onlinePaymentEnabledFrom } = await import('../../../server/utils/online-payment')

describe('onlinePaymentEnabledFrom (D-73)', () => {
  it('is off when the setting is absent, empty or anything but true', () => {
    expect(onlinePaymentEnabledFrom({ public: {} })).toBe(false)
    expect(onlinePaymentEnabledFrom({ public: { onlinePaymentEnabled: '' } })).toBe(false)
    expect(onlinePaymentEnabledFrom({ public: { onlinePaymentEnabled: false } })).toBe(false)
    expect(onlinePaymentEnabledFrom({ public: { onlinePaymentEnabled: 'false' } })).toBe(false)
    expect(onlinePaymentEnabledFrom({ public: { onlinePaymentEnabled: '1' } })).toBe(false)
  })

  it('is on only for true, as a boolean or the string Nuxt may pass', () => {
    expect(onlinePaymentEnabledFrom({ public: { onlinePaymentEnabled: true } })).toBe(true)
    expect(onlinePaymentEnabledFrom({ public: { onlinePaymentEnabled: 'true' } })).toBe(true)
  })
})
