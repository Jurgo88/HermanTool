import { describe, expect, it } from 'vitest'
import {
  overdueReminderText,
  pickupReminderText,
  reservationConfirmationText,
  returnReminderText,
} from '../../../../server/contexts/notification/copy'

describe('Customer email copy (#189, D-20)', () => {
  const confirmation = reservationConfirmationText({
    customerName: 'Jana Nováková',
    lines: [{ name: 'Vŕtačka', quantity: 2, period: '5. – 7. 3. 2026' }],
    depositTotal: '100,00 €',
    termsVersion: 'v1',
    accessLinkUrl: 'https://example.test/reservations/access/tok',
  })

  it('names the tool, the quantity, the period, the deposit and the link', () => {
    expect(confirmation.body).toContain('Vŕtačka × 2, 5. – 7. 3. 2026')
    expect(confirmation.body).toContain('100,00 €')
    expect(confirmation.body).toContain('https://example.test/reservations/access/tok')
    expect(confirmation.body).toContain('verzia v1')
  })

  it('shows a map-priced Delivery once, with its km, and the Collection as included (D-74)', () => {
    const { body } = reservationConfirmationText({
      customerName: 'Jana Nováková',
      lines: [{ name: 'Vŕtačka', quantity: 1, period: '5. – 7. 3. 2026' }],
      depositTotal: '100,00 €',
      termsVersion: 'v1',
      accessLinkUrl: 'https://example.test/r',
      onSiteRentalFee: '48,00 €',
      deliveries: [
        {
          leg: 'delivery',
          timeWindow: 'morning',
          place: 'Hlavná 1, Topoľčany',
          fee: '18,00 €',
          outsideZone: false,
          distanceKm: 12,
          included: false,
        },
        {
          leg: 'collection',
          timeWindow: 'afternoon',
          place: 'Hlavná 1, Topoľčany',
          fee: '0,00 €',
          outsideZone: false,
          distanceKm: 12,
          included: true,
        },
      ],
    })
    expect(body).toContain(
      'Dovoz v prvý deň prenájmu, dopoludnia: Hlavná 1, Topoľčany (dovoz a odvoz 18,00 €, 12 km od nás)',
    )
    expect(body).toContain(
      'Odvoz v posledný deň prenájmu, popoludní: Hlavná 1, Topoľčany (v cene dovozu)',
    )
    expect(body).not.toContain('(0,00 €)')
  })

  it('names the requested time of each leg and says the driver confirms it (D-75)', () => {
    const { body } = reservationConfirmationText({
      customerName: 'Jana Nováková',
      lines: [{ name: 'Vŕtačka', quantity: 1, period: '5. – 7. 3. 2026' }],
      depositTotal: '100,00 €',
      termsVersion: 'v1',
      accessLinkUrl: 'https://example.test/r',
      deliveries: [
        {
          leg: 'delivery',
          timeWindow: 'morning',
          requestedTime: '9:30',
          place: 'Hlavná 1, Topoľčany',
          fee: '18,00 €',
          outsideZone: false,
          distanceKm: 12,
          included: false,
        },
        {
          leg: 'collection',
          timeWindow: 'afternoon',
          requestedTime: '14:00',
          place: 'Hlavná 1, Topoľčany',
          fee: '0,00 €',
          outsideZone: false,
          distanceKm: 12,
          included: true,
        },
      ],
    })
    expect(body).toContain('Dovoz v prvý deň prenájmu, o 9:30: Hlavná 1, Topoľčany')
    expect(body).toContain(
      'Odvoz v posledný deň prenájmu, o 14:00: Hlavná 1, Topoľčany (v cene dovozu)',
    )
    expect(body).toContain('Je to vami požadovaný čas, vodič vám ho potvrdí telefonicky.')
    expect(body).not.toContain('dopoludnia')
  })

  it('says the deposit is paid in cash even when the total is unknown', () => {
    const text = reservationConfirmationText({
      customerName: 'A',
      lines: [],
      depositTotal: null,
      termsVersion: null,
      accessLinkUrl: 'https://example.test/x',
    })
    expect(text.body).toContain('v hotovosti')
    expect(text.body).not.toContain('verzia')
  })

  it('promises nothing that is blocked by an open question (OQ #1, OQ #2)', () => {
    const all = [
      confirmation,
      pickupReminderText({ customerName: 'A', assetTypeName: 'Píla', period: 'dnes' }),
      returnReminderText({ customerName: 'A', assetTypeName: 'Píla', dueDay: 'dnes' }),
      overdueReminderText({ customerName: 'A', assetTypeName: 'Píla', dueDay: 'včera' }),
    ]
    for (const { subject, body } of all) {
      expect(`${subject} ${body}`).not.toMatch(/storn|vrátenie peňazí|refund|nahrajte|nahrať/i)
    }
  })

  it('says the Reservation starts tomorrow in the pickup reminder (D-68)', () => {
    expect(
      pickupReminderText({ customerName: 'A', assetTypeName: 'Píla', period: 'x' }).body,
    ).toContain('zajtra')
  })

  it('names the tool in each reminder', () => {
    expect(
      pickupReminderText({ customerName: 'A', assetTypeName: 'Píla', period: 'x' }).body,
    ).toContain('Píla')
    expect(
      returnReminderText({ customerName: 'A', assetTypeName: 'Píla', dueDay: 'x' }).body,
    ).toContain('Píla')
    expect(
      overdueReminderText({ customerName: 'A', assetTypeName: 'Píla', dueDay: 'x' }).body,
    ).toContain('Píla')
  })
})
