import {
  SHIPMENT_ASSIGNMENT_MAX_BATCH,
  type ShipmentCustomerAssignmentCommand,
} from "../domain/shipment-customer-assignment";
import { parsePagination } from "@nexora/shared/validation";
import { isUuid } from "../../common/validation/uuid";
import { invalid, shipmentRecord } from "../domain/shipment";
import type { ShipmentPageQuery } from "./shipment-read.port";
export function shipmentId(value: unknown): string {
  if (!isUuid(value)) invalid();
  return value.toLowerCase();
}
export function shipmentHistoryQuery(input: unknown): ShipmentPageQuery {
  const raw = shipmentRecord(input, ["page", "pageSize"]);
  const page = parsePagination(raw.page, raw.pageSize);
  if (!page) invalid();
  return { page: page.page, pageSize: page.pageSize };
}

export function shipmentCustomerAssignment(
  input: unknown,
): ShipmentCustomerAssignmentCommand {
  const raw = shipmentRecord(input, [
    "customerId",
    "shipments",
    "confirmReassignment",
  ]);
  const customerId = shipmentId(raw.customerId);
  if (
    typeof raw.confirmReassignment !== "boolean" ||
    !Array.isArray(raw.shipments) ||
    raw.shipments.length < 1 ||
    raw.shipments.length > SHIPMENT_ASSIGNMENT_MAX_BATCH
  )
    invalid();
  const shipments = Array.from(raw.shipments, (value: unknown) => {
    const row = shipmentRecord(value, ["id", "expectedCustomerId"]);
    return {
      id: shipmentId(row.id),
      expectedCustomerId:
        row.expectedCustomerId === null
          ? null
          : shipmentId(row.expectedCustomerId),
    };
  });
  if (new Set(shipments.map(({ id }) => id)).size !== shipments.length)
    invalid();
  return {
    customerId,
    shipments,
    confirmReassignment: raw.confirmReassignment,
  };
}
