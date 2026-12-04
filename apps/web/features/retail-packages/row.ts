import type { ShipmentSummary, RetailRow } from "./types.ts";
import { providerLabel, stageLabel, stageToTab } from "./presentation.ts";
import {
  formatWeight,
  formatMoney,
  formatDate,
  type NumericDisplayMode,
} from "./format.ts";
function fee(
  group: ShipmentSummary["chargeSummary"]["unitPrice"],
  mode: NumericDisplayMode,
): string {
  if (group.state === "MULTIPLE") return "Nhiều dòng";
  if (group.state === "SINGLE")
    return formatMoney(group.amount, group.currency, mode);
  return "—";
}
function freightPrice(s: ShipmentSummary, mode: NumericDisplayMode): string {
  if (s.freightUnitPrice === null) return fee(s.chargeSummary.unitPrice, mode);
  const amount = formatMoney(
    s.freightUnitPrice.amount,
    s.freightUnitPrice.currency,
    mode,
  );
  return amount === "—" ? "—" : `${amount}/${s.freightUnitPrice.unit}`;
}
export function toRetailRow(
  s: ShipmentSummary,
  mode: NumericDisplayMode = "exact",
): RetailRow {
  return {
    id: s.id,
    trackingCode: s.trackingCode,
    customerId: s.customerId,
    customer: s.customer,
    carrierLabel: providerLabel(s.provider),
    productName:
      s.itemSummary.firstName === null
        ? "—"
        : s.itemSummary.firstName +
          (s.itemSummary.lineCount > 1
            ? ` +${s.itemSummary.lineCount - 1}`
            : ""),
    itemCount: s.itemCount === null ? "—" : String(s.itemCount),
    packageCount: s.packageCount === null ? "—" : String(s.packageCount),
    originWarehouseDate: formatDate(s.milestoneSummary.originReceivedAt),
    originWarehouseExportDate: formatDate(
      s.milestoneSummary.originDispatchedAt,
    ),
    destWarehouseDate: formatDate(s.milestoneSummary.destReceivedAt),
    destWarehouseExportDate: formatDate(s.milestoneSummary.destDispatchedAt),
    weightKg: formatWeight(s.weightKg, mode),
    freightUnitPrice: freightPrice(s, mode),
    actualPackageCount:
      s.actualPackageCount === null ? "—" : String(s.actualPackageCount),
    domesticShipCNY: fee(s.chargeSummary.domesticShipping, mode),
    valueCNY: formatMoney(s.declaredValue, s.declaredCurrency, mode),
    hasInsurance: s.serviceSummary.insurance,
    hasInspection: s.serviceSummary.counting,
    hasWoodenCrate: s.serviceSummary.fragileGoods,
    hasBubbleWrap: s.serviceSummary.foam,
    status: stageToTab(s.logisticsStage),
    statusText: stageLabel(s.logisticsStage),
    originWarehouseName: s.originWarehouse ?? "—",
    destWarehouseName:
      s.destinationWarehouse ?? s.milestoneSummary.destWarehouse ?? "—",
    totalAmountVND: formatMoney(s.totalAmount, s.totalCurrency, mode),
  };
}
