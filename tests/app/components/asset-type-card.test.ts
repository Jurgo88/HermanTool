import { describe, expect, it } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import AssetTypeCard from '~/components/AssetTypeCard.vue'
import { sk } from '~/i18n/sk'

// C-23 (D-58, D-78, S-01). Two things a card must not get wrong: a missing
// photograph is a placeholder, never a broken image, and the price carries
// its currency (D-21) through the formatting module (D-51).
const base = {
  assetTypeId: 42,
  name: 'Bosch GBH 2-26 DFR, vŕtacie kladivo 220V',
  dayRate: { amount: 1500, currency: 'EUR' },
}

describe('AssetTypeCard (C-23)', () => {
  it('links the whole card to the S-02 detail', async () => {
    const card = await mountSuspended(AssetTypeCard, { props: { ...base, imageUrl: null } })

    expect(card.element.tagName).toBe('A')
    expect(card.attributes('href')).toBe('/naradie/42')
  })

  it('shows the primary photograph from its same-origin URL, with an empty alt', async () => {
    const url = '/catalog-img/00000000-0000-0000-0000-000000000001/42/00000000-0000-0000-0000-000000000002.webp'
    const card = await mountSuspended(AssetTypeCard, { props: { ...base, imageUrl: url } })
    const img = card.find('img')

    expect(img.attributes('src')).toBe(url)
    expect(img.attributes('alt')).toBe('')
    expect(card.text()).not.toContain(sk.publicCatalog.imagePlaceholder)
  })

  it('renders a text placeholder, not an <img>, when there is no photograph', async () => {
    const card = await mountSuspended(AssetTypeCard, { props: { ...base, imageUrl: null } })

    expect(card.find('img').exists()).toBe(false)
    expect(card.text()).toContain(sk.publicCatalog.imagePlaceholder)
  })

  it('formats the day rate with its currency and the per-day suffix', async () => {
    const card = await mountSuspended(AssetTypeCard, { props: { ...base, imageUrl: null } })

    expect(card.text()).toContain(base.name)
    expect(card.text()).toMatch(/15,00\s€/)
    expect(card.text()).toContain(sk.publicCatalog.perDaySuffix)
  })

  // D-55 (#304): the operating caution as a strip on the image, so the
  // card keeps its height; none when the AssetType has no notice.
  it('shows the handlingNotice on the card, with the full text in its title', async () => {
    const card = await mountSuspended(AssetTypeCard, {
      props: { ...base, imageUrl: null, handlingNotice: 'Dvojtakt — benzín s olejom 1:50' },
    })
    const notice = card.find('.asset-type-card__notice')

    expect(notice.text()).toBe('Dvojtakt — benzín s olejom 1:50')
    expect(notice.attributes('title')).toBe('Dvojtakt — benzín s olejom 1:50')
  })

  it('shows no notice strip when the AssetType has none', async () => {
    const card = await mountSuspended(AssetTypeCard, { props: { ...base, imageUrl: null, handlingNotice: '' } })

    expect(card.find('.asset-type-card__notice').exists()).toBe(false)
  })

  // D-87: no unit to rent is a derived fact, said in words — never "taken".
  it('marks an AssetType with an empty pool as currently unavailable', async () => {
    const card = await mountSuspended(AssetTypeCard, {
      props: { ...base, imageUrl: null, poolEmpty: true },
    })

    expect(card.find('.derived-badge').text()).toBe(sk.publicCatalog.poolEmptyBadge)
  })

  it('shows no badge when the pool has a unit', async () => {
    const card = await mountSuspended(AssetTypeCard, { props: { ...base, imageUrl: null } })

    expect(card.find('.derived-badge').exists()).toBe(false)
  })
})

