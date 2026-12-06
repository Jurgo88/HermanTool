// The words of the four Customer emails, in one file so the owner can read and
// approve all of them in one place (D-20: no user-facing text scattered through
// the code; #189). Pure text: every value arrives already formatted, and
// nothing here knows what a Reservation is (Notification stays dumb, D-28).
//
// Register: Slovak, "vykanie", plain sentences, no exclamation marks, the same
// as the interface (design foundation §7). The signature is the Tenant's
// trading name, copy and not configuration, as on the public header (D-59).
//
// What these emails deliberately do NOT say:
//   - nothing about uploading an identity document: that channel is blocked
//     until OQ #2 gives the retention window a value, and a Customer must not
//     be sent to a step that will refuse them. The counter takes the document
//     at pickup (FR-13), and the emails say to bring it;
//   - no cancellation or refund wording (OQ #1);
//   - no opening hours or address, which the system does not hold.
const TRADING_NAME = 'Rent Star'

// What a Customer reads when a tool's name cannot be found. The Operator
// worklists show "AssetType 13" instead (a row must not vanish); an email
// must not.
export const UNNAMED_ASSET_TYPE = 'vaše náradie'

export interface EmailText {
  subject: string
  body: string
}

const greeting = (name: string) => `Dobrý deň, ${name},`
const signoff = `S pozdravom\n${TRADING_NAME}`

const PICKUP_NEEDS = 'Pri prevzatí si prineste doklad totožnosti.'

export function reservationConfirmationText(params: {
  customerName: string
  lines: { name: string; quantity: number; period: string }[]
  depositTotal: string | null
  termsVersion: string | null
  accessLinkUrl: string
  // D-65: the rental fee due at pickup when the group is paid on site;
  // absent for a group already paid online.
  onSiteRentalFee?: string | null
  // D-66: Delivery / Collection legs, values already formatted.
  deliveries?: {
    leg: 'delivery' | 'collection'
    timeWindow: 'morning' | 'afternoon'
    // D-75: the requested time, formatted ("9:30"); null on legs recorded
    // before it.
    requestedTime?: string | null
    place: string
    fee: string | null
    outsideZone: boolean
    // D-74: road km of a map-priced service; true on the leg included in it.
    distanceKm?: number | null
    included?: boolean
  }[]
}): EmailText {
  const lines = params.lines
    .map((line) => `- ${line.name}${line.quantity > 1 ? ` × ${line.quantity}` : ''}, ${line.period}`)
    .join('\n')
  const deposit = params.depositTotal
    ? `Zálohu ${params.depositTotal} zaplatíte v hotovosti pri prevzatí, nie kartou.`
    : 'Zálohu zaplatíte v hotovosti pri prevzatí, nie kartou.'
  const terms = params.termsVersion
    ? `\nPotvrdili ste podmienky prenájmu (verzia ${params.termsVersion}).\n`
    : ''
  const deliveries = (params.deliveries ?? []).map((d) => {
    const what = d.leg === 'delivery' ? 'Dovoz v prvý deň prenájmu' : 'Odvoz v posledný deň prenájmu'
    const when = d.requestedTime
      ? `o ${d.requestedTime}`
      : d.timeWindow === 'morning'
        ? 'dopoludnia'
        : 'popoludní'
    const price = d.outsideZone
      ? 'cenu vám oznámime telefonicky a zaplatíte ju vodičovi'
      : d.included
        ? 'v cene dovozu'
        : d.distanceKm != null
          ? `dovoz a odvoz ${d.fee ?? ''}, ${d.distanceKm} km od nás`
          : `${d.fee ?? ''}`
    return `- ${what}, ${when}: ${d.place} (${price})`
  })
  const logistics = deliveries.length
    ? `\n${deliveries.join('\n')}\n${
        params.deliveries!.some((d) => d.requestedTime)
          ? 'Je to vami požadovaný čas, vodič vám ho potvrdí telefonicky.'
          : 'Presný čas vám dohodne vodič telefonicky.'
      } Doklad totožnosti si pripravte aj pri dovoze.\n`
    : ''

  return {
    subject: 'Rezervácia je potvrdená',
    body:
      `${greeting(params.customerName)}\n\n` +
      (params.onSiteRentalFee
        ? `vaša rezervácia je potvrdená:\n\n${lines}\n\n` +
          `Nájomné ${params.onSiteRentalFee} zaplatíte pri prevzatí (hotovosť, karta alebo QR kód).\n`
        : `vaša rezervácia je potvrdená a zaplatená:\n\n${lines}\n\n`) +
      `${PICKUP_NEEDS} ${deposit}\n` +
      `${logistics}\n` +
      `Rezerváciu si môžete kedykoľvek pozrieť tu:\n${params.accessLinkUrl}\n` +
      `${terms}\n` +
      `Tešíme sa na vás.\n\n${signoff}`,
  }
}

// D-65: an on-site ReservationGroup is confirmed only when the Customer
// follows this link. Until then the days are held only briefly, exactly
// like an unpaid online checkout.
export function onSiteConfirmationRequestText(params: {
  customerName: string
  lines: { name: string; quantity: number; period: string }[]
  rentalFee: string
  confirmUrl: string
}): EmailText {
  const lines = params.lines
    .map((line) => `- ${line.name}${line.quantity > 1 ? ` × ${line.quantity}` : ''}, ${line.period}`)
    .join('\n')
  return {
    subject: 'Potvrďte svoju rezerváciu',
    body:
      `${greeting(params.customerName)}\n\n` +
      `ďakujeme za rezerváciu s platbou na mieste:\n\n${lines}\n\n` +
      `Rezerváciu potvrdíte kliknutím na tento odkaz:\n${params.confirmUrl}\n\n` +
      `Kým ju nepotvrdíte, termín vám držíme len krátko. ` +
      `Nájomné ${params.rentalFee} zaplatíte pri prevzatí. ${PICKUP_NEEDS}\n\n` +
      `Ak ste rezerváciu nerobili vy, tento e-mail môžete ignorovať.\n\n${signoff}`,
  }
}

export function pickupReminderText(params: {
  customerName: string
  assetTypeName: string
  period: string
}): EmailText {
  return {
    subject: 'Pripomienka: vyzdvihnutie náradia',
    body:
      `${greeting(params.customerName)}\n\n` +
      `pripomíname, že vaša rezervácia sa začína zajtra (${params.period}):\n\n` +
      `- ${params.assetTypeName}\n\n` +
      `${PICKUP_NEEDS} Zálohu zaplatíte v hotovosti.\n\n${signoff}`,
  }
}

export function returnReminderText(params: {
  customerName: string
  assetTypeName: string
  dueDay: string
}): EmailText {
  return {
    subject: 'Pripomienka: vrátenie náradia',
    body:
      `${greeting(params.customerName)}\n\n` +
      `pripomíname, že ${params.assetTypeName} treba vrátiť ${params.dueDay}.\n\n` +
      `Ďakujeme, že ho vrátite načas.\n\n${signoff}`,
  }
}

export function overdueReminderText(params: {
  customerName: string
  assetTypeName: string
  dueDay: string
}): EmailText {
  return {
    subject: 'Náradie ste mali vrátiť',
    body:
      `${greeting(params.customerName)}\n\n` +
      `${params.assetTypeName} sa malo vrátiť ${params.dueDay} a zatiaľ sme ho neprijali späť. ` +
      `Prosíme, vráťte ho čo najskôr, alebo nás kontaktujte.\n\n${signoff}`,
  }
}
