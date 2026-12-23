import { describe, expect, it } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import ScanTarget from '~/components/ScanTarget.vue'

// C-10 (D-45). S-10 HandoverOut (#377) embeds the camera inside a form that
// already owns the tag-code field, so ScanTarget must be able to drop its own
// manual form there; everywhere else the typed fallback stays.
const props = {
  hintText: 'hint',
  deniedText: 'denied',
  unsupportedText: 'unsupported',
  manualLabel: 'Kód štítku',
  manualAction: 'Vyhľadať',
  scanningLabel: 'Hľadám',
}

describe('ScanTarget (C-10)', () => {
  it('keeps the typed fallback by default', async () => {
    const target = await mountSuspended(ScanTarget, { props })
    expect(target.find('form.scan-target__manual').exists()).toBe(true)
  })

  it('renders the camera alone when withManual is false', async () => {
    const target = await mountSuspended(ScanTarget, { props: { ...props, withManual: false } })
    expect(target.find('form').exists()).toBe(false)
  })
})
