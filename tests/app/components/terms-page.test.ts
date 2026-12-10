import { describe, expect, it } from 'vitest'
import { mountSuspended, registerEndpoint } from '@nuxt/test-utils/runtime'
import TermsPage from '~/pages/podmienky.vue'
import { sk } from '~/i18n/sk'

// S-07, D-35, #248: the owner's draft of the rental terms. The articles
// cross-reference each other by number ("podľa článku 9"), so a new
// article must not leave a gap or a duplicate in the numbering.
describe('terms page (S-07, D-35)', () => {
  it('numbers the articles 1…n with no gap or duplicate', () => {
    const numbers = sk.draft.terms.sections
      .map((section) => /^(\d+)\./.exec(section.heading)?.[1])
      .filter((n): n is string => n !== undefined)
      .map(Number)

    expect(numbers).toEqual(numbers.map((_, index) => index + 1))
  })

  it('renders the emphasised paragraph distinctly, with its text', async () => {
    const page = await mountSuspended(TermsPage)
    const emphasis = page.findAll('.legal-page__emphasis')

    expect(emphasis).toHaveLength(1)
    expect(emphasis[0]!.find('strong').text()).toContain('ako keby bolo vaše vlastné')
  })

  it('shows the version that checkout records on acceptance', async () => {
    const page = await mountSuspended(TermsPage)

    expect(page.text()).toContain(sk.draft.terms.version)
  })

  // #303, #301: the hours (also pickup and return) and the contact come
  // from the Tenant settings, never a placeholder left in the text.
  it('fills the opening hours, phone and e-mail from the shop information', async () => {
    const weekday = { open: '07:00', close: '17:00' }
    registerEndpoint('/api/public/shop-info', () => ({
      openingHours: { 1: weekday, 2: weekday, 3: weekday, 4: weekday, 5: weekday, 6: { open: '08:00', close: '12:00' }, 7: null },
      phone: '+421 911 503 696',
      phoneHref: 'tel:+421911503696',
      email: 'greenstar@greenstar.sk',
      address: 'Májová 103, 956 21 Jacovce',
      mapAvailable: false,
      mapLink: null,
    }))
    const page = await mountSuspended(TermsPage)
    const text = page.text()

    expect(text).toContain('Otváracie hodiny: Po – Pi 7:00 – 17:00, So 8:00 – 12:00, Ne zatvorené.')
    expect(text).toContain('telefón +421 911 503 696')
    expect(text).not.toMatch(/\{(openingHours|phone|email)\}/)
  })
})

