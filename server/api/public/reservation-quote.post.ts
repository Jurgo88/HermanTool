import { z } from 'zod'
import { InvalidRentalPeriodError, todayRentalDay } from '../../contexts/availability-reservation'
import { AssetTypeNotFoundError } from '../../contexts/catalog'
import { createCatalogDeps } from '../../utils/catalog-deps'
import { quoteReservationLines } from '../../utils/reservation-quote'
import { deliverySettingsOf, getTenantSettings } from '../../utils/tenant-settings'
import {
  DeliveryAddressNotFoundError,
  DeliveryBeyondMaxDistanceError,
  DeliveryDistanceUnavailableError,
  LogisticsDeliveryError,
  quoteDeliveryRequests,
  type DeliveryQuote,
} from '../../contexts/logistics-delivery'
import { createMonetaryAmount } from '../../contexts/_shared'
import { deliveryRequestSchema } from '../../utils/availability-reservation-validation'
import { addAmounts } from '../../utils/group-charges'
import {
  createDeliveryDistanceGateway,
  translateLogisticsDeliveryError,
} from '../../utils/logistics-delivery-deps'
import { getSeededTenantId } from '../../utils/tenant'

const dayPattern = /^\d{4}-\d{2}-\d{2}$/

const bodySchema = z.object({
  lines: z
    .array(
      z.object({
        assetTypeId: z.number().int().positive(),
        period: z.object({
          startDay: z.string().regex(dayPattern),
          endDay: z.string().regex(dayPattern),
        }),
        quantity: z.number().int().min(1).max(50),
      }),
    )
    .min(1)
    .max(50),
  // D-66: priced on the server; outside-zone legs carry no fee yet.
  deliveries: z.array(deliveryRequestSchema).max(2).default([]),
})

// S-03 (FR-02, FR-09, D-07; issue #164): the rental fee and the deposit
// for a draft, computed server-side so the browser does no date
// arithmetic (D-51) and shows exactly what Stripe will charge. A Visitor
// is not identified and nothing is written — a quote is not a hold.
export default defineEventHandler(async (event) => {
  const { lines, deliveries } = await readValidatedBody(event, bodySchema.parse)
  const { repo, sql, close } = createCatalogDeps(event)

  try {
    const tenantId = await getSeededTenantId(sql)
    // D-65: both prices — on site and online with the Tenant's discount.
    const settings = await getTenantSettings(sql, tenantId)
    const { onlinePaymentDiscountBasisPoints } = settings
    // D-74: an address the map cannot price does not fail the whole quote:
    // the rental is priced, and `deliveryProblem` tells the checkout to ask
    // for another address or a call. The checkout itself still refuses it.
    let deliveryQuote: DeliveryQuote = { quoted: [], fee: null, distanceKm: null, destinationLabel: null }
    let deliveryProblem: { code: string; distanceKm?: number; maxDistanceKm?: number } | null = null
    try {
      deliveryQuote = await quoteDeliveryRequests({
        settings: deliverySettingsOf(settings),
        requests: deliveries,
        gateway: deliveries.length > 0 ? createDeliveryDistanceGateway(event) : null,
      })
    } catch (err) {
      if (err instanceof DeliveryBeyondMaxDistanceError) {
        deliveryProblem = { code: err.name, distanceKm: err.distanceKm, maxDistanceKm: err.maxDistanceKm }
      } else if (err instanceof DeliveryAddressNotFoundError || err instanceof DeliveryDistanceUnavailableError) {
        deliveryProblem = { code: err.name }
      } else {
        throw err
      }
    }
    const quotedDeliveries = deliveryQuote.quoted
    const quote = await quoteReservationLines(
      lines,
      async (assetTypeId) => {
        const assetType = await repo.getAssetType(tenantId, assetTypeId)
        return assetType?.published ? assetType : null
      },
      { today: todayRentalDay(), onlineDiscountBasisPoints: onlinePaymentDiscountBasisPoints },
    )
    // D-66: in-zone fees join both totals, never discounted (D-65).
    const deliveryFeeTotal = createMonetaryAmount(
      quotedDeliveries.reduce((sum, d) => sum + (d.fee?.amount ?? 0), 0),
      quote.rentalFeeTotal.currency,
    )
    return {
      ...quote,
      deliveries: quotedDeliveries.map((d) => ({
        leg: d.request.leg,
        outsideZone: d.request.outsideZone,
        fee: d.fee,
      })),
      // D-74: the service's road km and the address the map matched.
      delivery: {
        fee: deliveryQuote.fee,
        distanceKm: deliveryQuote.distanceKm,
        destinationLabel: deliveryQuote.destinationLabel,
        problem: deliveryProblem,
      },
      deliveryFeeTotal,
      onlineTotal: addAmounts(quote.onlineRentalFeeTotal, deliveryFeeTotal),
      onSiteTotal: addAmounts(quote.rentalFeeTotal, deliveryFeeTotal),
    }
  } catch (err) {
    if (err instanceof LogisticsDeliveryError) translateLogisticsDeliveryError(err)
    if (err instanceof AssetTypeNotFoundError) {
      throw createError({
        statusCode: 404,
        statusMessage: err.message,
        data: { code: err.constructor.name },
      })
    }
    if (err instanceof InvalidRentalPeriodError) {
      throw createError({
        statusCode: 400,
        statusMessage: err.message,
        data: { code: err.constructor.name },
      })
    }
    throw err
  } finally {
    await close()
  }
})
