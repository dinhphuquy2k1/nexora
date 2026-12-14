import type { CustomerStatusCode } from "@nexora/shared";
import type {
  ShipmentWeightUnitCode,
  LogisticsStageCode,
  ShipmentMilestoneCodeValue,
  ShipmentServiceCodeValue,
} from "@nexora/shared/shipment";
export interface ShipmentQuery {
  page: number;
  pageSize: number;
  q?: string;
  hasCustomer?: boolean;
  customerId?: string;
  shipmentQ?: string;
  searchPhone?: string;
  stage?: LogisticsStageCode;
}
export interface Pagination {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}
export interface ShipmentFreightPriceView {
  amount: string;
  currency: string;
  unit: ShipmentWeightUnitCode;
}
export interface ShipmentSummary {
  actualPackageCount: number | null;
  destinationWarehouse: string | null;
  freightUnitPrice: ShipmentFreightPriceView | null;
  id: string;
  code: string;
  trackingCode: string;
  shipmentKind: string;
  provider: string | null;
  logisticsStage: LogisticsStageCode;
  providerStatus: string | null;
  providerClaimStatus: string | null;
  customerId: string | null;
  customer: ShipmentCustomerSummary | null;
  originWarehouse: string | null;
  weightKg: string | null;
  packageCount: number | null;
  itemCount: number | null;
  declaredValue: string | null;
  declaredCurrency: string | null;
  serviceSummary: ShipmentServiceSummary;
  chargeSummary: ShipmentChargeSummary;
  milestoneSummary: ShipmentMilestoneSummary;
  itemSummary: { firstName: string | null; lineCount: number };
  totalAmount: string | null;
  totalCurrency: string | null;
  createdAt: Date;
  updatedAt: Date;
}
export interface ShipmentServiceSummary {
  insurance: boolean | null;
  counting: boolean | null;
  fragileGoods: boolean | null;
  foam: boolean | null;
}
export interface ShipmentServiceView {
  id: string;
  serviceCode: ShipmentServiceCodeValue;
  enabled: boolean;
}
export interface ShipmentChargeView {
  id: string;
  lineNo: number;
  chargeCode: string;
  amount: string;
  currency: string;
  providerLabel: string | null;
}
export interface ShipmentAmountSummary {
  state: "NONE" | "SINGLE" | "MULTIPLE";
  amount: string | null;
  currency: string | null;
}
export interface ShipmentChargeSummary {
  unitPrice: ShipmentAmountSummary;
  domesticShipping: ShipmentAmountSummary;
  insurance: ShipmentAmountSummary;
  counting: ShipmentAmountSummary;
  woodPacking: ShipmentAmountSummary;
  bubbleWrap: ShipmentAmountSummary;
  hasInsurance: boolean;
  hasCounting: boolean;
  hasWoodPacking: boolean;
  hasBubbleWrap: boolean;
}
export interface ShipmentMilestoneSummary {
  originReceivedAt: Date | null;
  originDispatchedAt: Date | null;
  destReceivedAt: Date | null;
  destDispatchedAt: Date | null;
  destWarehouse: string | null;
}
export interface ShipmentMilestoneView {
  id: string;
  milestoneCode: ShipmentMilestoneCodeValue;
  occurredAt: Date;
  locationName: string | null;
  providerLabel: string | null;
}
export interface ShipmentItemView {
  id: string;
  lineNo: number;
  name: string;
  quantity: number | null;
  unitValue: string | null;
  currency: string | null;
}
export interface ShipmentDetail extends ShipmentSummary {
  providerPaidAmount: string | null;
  providerRemainingAmount: string | null;
  providerPaidAt: Date | null;
  originWarehouseProviderId: string | null;
  providerCreatedAt: Date | null;
  lastMileMethod: string | null;
  serviceLevel: string | null;
  milestones: ShipmentMilestoneView[];
  items: ShipmentItemView[];
  exchangeRate: string | null;
  exchangeRateAt: Date | null;
  providerUpdatedAt: Date | null;
  lastSyncedAt: Date | null;
  assigneeUserId: string | null;
  internalNote: string | null;
  charges: ShipmentChargeView[];
  services: ShipmentServiceView[];
}
export interface ShipmentHistoryView {
  id: string;
  sourceVersion: number;
  processorVersion: number;
  fromStage: LogisticsStageCode | null;
  toStage: LogisticsStageCode;
  providerStatus: string | null;
  providerChangedAt: Date | null;
  observedAt: Date;
}
export interface ShipmentPage {
  shipments: ShipmentSummary[];
  pagination: Pagination;
  stats: {
    total: number;
    byStage: Record<LogisticsStageCode, number>;
    claims: null;
  };
  claimFilterAvailable: false;
}
export interface ShipmentHistoryPage {
  history: ShipmentHistoryView[];
  pagination: Pagination;
}
export abstract class ShipmentReadPort {
  abstract list(owner: string, query: ShipmentQuery): Promise<ShipmentPage>;
  abstract get(owner: string, id: string): Promise<ShipmentDetail>;
  abstract history(
    owner: string,
    id: string,
    query: ShipmentQuery,
  ): Promise<ShipmentHistoryPage>;
}

export interface ShipmentCustomerSummary {
  id: string;
  code: string;
  name: string;
  status: CustomerStatusCode;
}
