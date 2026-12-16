// S-20/S-19 merged into Náradie (D-88, D-87, D-38; #353): how the units of
// each AssetType stand, for the admin list's chips and filters. Derived on
// every read (FR-28), never stored.
//
//   - rentable: in service and at the counter;
//   - out: with a Customer or being inspected — still in the pool (D-38);
//   - toLabel: registered, never in service yet — waiting for its label (W9);
//   - offline: taken out of service after having been in it;
//   - poolEmpty: no unit counts towards capacity, so S-01/S-02 say
//     "Momentálne nedostupné" (D-87). An AssetType with no unit at all is
//     simply absent from the summary, and is pool-empty too.
import type { AssetStatus } from '../contexts/asset-registry'

export interface AssetTypeUnitSummary {
  assetTypeId: number
  rentable: number
  out: number
  toLabel: number
  offline: number
  poolEmpty: boolean
}

export function summariseAssetTypeUnits(
  tagged: { assetId: number; assetTypeId: number; status: AssetStatus }[],
  neverActivatedIds: ReadonlySet<number>,
): AssetTypeUnitSummary[] {
  const byType = new Map<number, AssetTypeUnitSummary>()
  for (const unit of tagged) {
    if (unit.status === 'retired') continue
    const summary = byType.get(unit.assetTypeId) ?? {
      assetTypeId: unit.assetTypeId,
      rentable: 0,
      out: 0,
      toLabel: 0,
      offline: 0,
      poolEmpty: true,
    }
    if (unit.status === 'rentable') summary.rentable += 1
    else if (unit.status === 'in_possession' || unit.status === 'under_inspection') summary.out += 1
    else if (neverActivatedIds.has(unit.assetId)) summary.toLabel += 1
    else summary.offline += 1
    summary.poolEmpty = summary.rentable + summary.out === 0
    byType.set(unit.assetTypeId, summary)
  }
  return [...byType.values()]
}
