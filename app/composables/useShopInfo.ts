// D-59 (#301, #302, #303): the Tenant's public shop information — opening
// hours (also the pickup and return hours), phone, e-mail, address, map.
// One request per page view, shared by S-01, the footer and the terms.
export interface ShopInfoView {
  openingHours: Record<
    '1' | '2' | '3' | '4' | '5' | '6' | '7',
    { open: string; close: string } | null
  > | null
  phone: string | null
  phoneHref: string | null
  email: string | null
  address: string | null
  mapEmbedUrl: string | null
  mapLink: string | null
}

export function useShopInfo() {
  return useFetch<ShopInfoView>('/api/public/shop-info', { key: 'shop-info', dedupe: 'defer' })
}
