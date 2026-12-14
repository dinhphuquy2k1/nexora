import {
  InvalidPhoneNumberError,
  PhoneNumber,
} from "../../common/value-objects/phone-number";
import {
  SHIPMENT_ASSIGNMENT_MAX_BATCH,
  type ShipmentCustomerAssignmentCommand,
} from "../domain/shipment-customer-assignment";
import { parsePagination } from "@nexora/shared/validation";
import {
  LogisticsStage,
  type LogisticsStageCode,
} from "@nexora/shared/shipment";
import { isUuid } from "../../common/validation/uuid";
import { ShipmentError, invalid, shipmentRecord } from "../domain/shipment";
import type { ShipmentQuery } from "./shipment-read.port";
export function shipmentId(value: unknown): string {
  if (!isUuid(value)) invalid();
  return value.toLowerCase();
}
export function shipmentQuery(input: unknown, history = false): ShipmentQuery {
  const raw = shipmentRecord(
    input,
    history
      ? ["page", "pageSize"]
      : [
          "page",
          "pageSize",
          "q",
          "stage",
          "claim",
          "hasCustomer",
          "customerId",
          "shipmentQ",
        ],
  );
  const page = parsePagination(raw.page, raw.pageSize);
  if (!page) invalid();
  const query: ShipmentQuery = { page: page.page, pageSize: page.pageSize };
  if (Object.hasOwn(raw, "q")) {
    if (typeof raw.q !== "string" || raw.q.length > 256 || raw.q.includes("\0"))
      invalid();
    query.q = raw.q;
    if (raw.q.length <= 64 && /\d/.test(raw.q)) {
      try {
        query.searchPhone = PhoneNumber.parse(raw.q, "VN").value;
      } catch (error) {
        if (!(error instanceof InvalidPhoneNumberError)) throw error;
      }
    }
  }
  if (Object.hasOwn(raw, "customerId"))
    query.customerId = shipmentId(raw.customerId);
  if (Object.hasOwn(raw, "shipmentQ")) {
    if (
      !query.customerId ||
      Object.hasOwn(raw, "q") ||
      typeof raw.shipmentQ !== "string" ||
      raw.shipmentQ.length > 256 ||
      raw.shipmentQ.includes("\0")
    )
      invalid();
    query.shipmentQ = raw.shipmentQ;
  }
  if (Object.hasOwn(raw, "hasCustomer")) {
    if (raw.hasCustomer !== "true" && raw.hasCustomer !== "false") invalid();
    query.hasCustomer = raw.hasCustomer === "true";
  }
  if (Object.hasOwn(raw, "stage")) {
    if (
      !Object.values(LogisticsStage).includes(raw.stage as LogisticsStageCode)
    )
      invalid();
    query.stage = raw.stage as LogisticsStageCode;
  }
  if (Object.hasOwn(raw, "claim")) {
    if (raw.claim !== "open") invalid();
    throw new ShipmentError("CLAIM_FILTER_UNAVAILABLE");
  }
  return query;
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
