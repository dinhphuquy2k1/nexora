import type { components, paths } from "@nexora/sdk";
import type { FilterCondition } from "./filters.ts";
export type ShipmentSummary = components["schemas"]["ShipmentSummaryDto"];
export type ShipmentDetail = components["schemas"]["ShipmentDetailDto"];
export type ShipmentPage = components["schemas"]["ShipmentPageDto"];
export type ShipmentHistoryPage =
  components["schemas"]["ShipmentHistoryPageDto"];
export type ShipmentHistory = components["schemas"]["ShipmentHistoryDto"];
type ApiQuery = NonNullable<
  paths["/api/shipments/search"]["post"]["requestBody"]["content"]["application/json"]
>;
export type ShipmentListQuery = Required<Pick<ApiQuery, "page" | "pageSize">> &
  Pick<
    ApiQuery,
    "q" | "stage" | "customerId" | "shipmentQ" | "quickFilter" | "filters"
  >;
export type RetailTabKey =
  | "all"
  | "to_origin"
  | "at_origin"
  | "in_transit"
  | "at_dest"
  | "delivered"
  | "disputed";
export interface TrackingStep {
  readonly title: string;
  readonly time: string;
  readonly completed: boolean;
  readonly current?: boolean;
  readonly description: string;
}
/** Formatted read-only view data; never persisted or used to derive backend totals. */
export interface RetailRow {
  readonly id: string;
  readonly trackingCode: string;
  readonly customerId: ShipmentSummary["customerId"];
  readonly customer: ShipmentSummary["customer"];
  readonly carrierLabel: string;
  readonly productName: string;
  readonly itemCount: string;
  readonly packageCount: string;
  readonly actualPackageCount: string;
  readonly originWarehouseDate: string;
  readonly originWarehouseExportDate: string;
  readonly destWarehouseDate: string;
  readonly destWarehouseExportDate: string;
  readonly weightKg: string;
  readonly freightUnitPrice: string;
  readonly domesticShipCNY: string;
  readonly valueCNY: string;
  readonly hasInsurance: boolean | null;
  readonly hasInspection: boolean | null;
  readonly hasWoodenCrate: boolean | null;
  readonly hasBubbleWrap: boolean | null;
  readonly status: Exclude<RetailTabKey, "all" | "disputed"> | null;
  readonly statusText: string;
  readonly originWarehouseName: string;
  readonly destWarehouseName: string;
  readonly totalAmountVND: string;
}

/** Column configuration for the retail packages table. */
export interface ColumnConfig {
  readonly id: string;
  readonly width: number;
  readonly basic?: boolean;
  readonly label: string;
  readonly defaultVisible: boolean;
  readonly required?: boolean;
  readonly align?: "left" | "center" | "right";
}

/** Column visibility map keyed by column id. */
export type ColumnVisibility = Record<string, boolean>;

/** URL navigation composed with session-memory Search criteria. */
export interface RetailQuery {
  readonly status: RetailTabKey;
  readonly search: string;
  readonly page: number;
  readonly pageSize: number;
  readonly filters: readonly FilterCondition[];
  readonly quickFilter?: ApiQuery["quickFilter"];
  readonly customerId?: string;
  readonly shipmentQ?: string;
}

export type ShipmentCustomerAssignment =
  components["schemas"]["ShipmentCustomerAssignmentDto"];
export type ShipmentCustomerAssignmentResult =
  components["schemas"]["ShipmentCustomerAssignmentResultDto"];
export type ShipmentAssignmentAction =
  components["schemas"]["ShipmentAssignmentOutcomeDto"]["action"];
