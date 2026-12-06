import { CustomerStatus, isCustomerStatus } from "@nexora/shared";
import { isUuid } from "@nexora/shared/validation";
import type {
  CustomerAssignmentShipment,
  AssignmentConfirmation,
} from "./CustomerAssignmentModal";
import type { Summary } from "../customers/types.ts";
import type { ShipmentCustomerAssignment } from "./types.ts";

export type AssignmentObservation =
  | "target-observed"
  | "original-observed"
  | "different-observed";
type AdmissionFailure =
  | "invalid-shipment"
  | "missing-customer"
  | "invalid-customer"
  | "inactive-customer"
  | "same-customer"
  | "confirmation-required";
export type AssignmentCommandDecision =
  | { readonly ok: true; readonly command: ShipmentCustomerAssignment }
  | { readonly ok: false; readonly reason: AdmissionFailure };

export function sameAssignmentUuid(left: unknown, right: unknown): boolean {
  return (
    isUuid(left) && isUuid(right) && left.toLowerCase() === right.toLowerCase()
  );
}

export function hasValidAssignmentProjection(
  shipment: Pick<CustomerAssignmentShipment, "id" | "customerId" | "customer">,
): boolean {
  if (!isUuid(shipment.id)) return false;
  const { customerId, customer } = shipment;
  if (customerId === null) return customer === null;
  return (
    !!customer &&
    sameAssignmentUuid(customerId, customer.id) &&
    typeof customer.code === "string" &&
    !!customer.code.trim() &&
    typeof customer.name === "string" &&
    !!customer.name.trim() &&
    isCustomerStatus(customer.status)
  );
}

export function matchesAssignmentConfirmation(
  shipment: CustomerAssignmentShipment,
  target: Pick<Summary, "id">,
  confirmation: AssignmentConfirmation | null,
): boolean {
  return (
    confirmation !== null &&
    sameAssignmentUuid(shipment.id, confirmation.shipmentId) &&
    sameAssignmentUuid(shipment.customerId, confirmation.expectedCustomerId) &&
    sameAssignmentUuid(target.id, confirmation.targetCustomerId)
  );
}

export function buildAssignmentCommand(
  shipment: CustomerAssignmentShipment,
  selected: Pick<Summary, "id" | "status"> | null,
  confirmation: AssignmentConfirmation | null,
): AssignmentCommandDecision {
  if (!hasValidAssignmentProjection(shipment))
    return { ok: false, reason: "invalid-shipment" };
  if (!selected) return { ok: false, reason: "missing-customer" };
  if (!isUuid(selected.id)) return { ok: false, reason: "invalid-customer" };
  if (selected.status !== CustomerStatus.ACTIVE)
    return { ok: false, reason: "inactive-customer" };
  if (sameAssignmentUuid(shipment.customerId, selected.id))
    return { ok: false, reason: "same-customer" };

  const reassign = shipment.customerId !== null;
  if (
    reassign &&
    !matchesAssignmentConfirmation(shipment, selected, confirmation)
  )
    return { ok: false, reason: "confirmation-required" };
  return {
    ok: true,
    command: {
      customerId: selected.id.toLowerCase(),
      shipments: [
        {
          id: shipment.id.toLowerCase(),
          expectedCustomerId: shipment.customerId?.toLowerCase() ?? null,
        },
      ],
      confirmReassignment: reassign,
    },
  };
}

export function classifyAssignmentObservation(
  command: ShipmentCustomerAssignment,
  shipment: Pick<CustomerAssignmentShipment, "customerId">,
): AssignmentObservation {
  if (sameAssignmentUuid(shipment.customerId, command.customerId))
    return "target-observed";
  const original = command.shipments[0]?.expectedCustomerId;
  if (
    (original === null && shipment.customerId === null) ||
    sameAssignmentUuid(original, shipment.customerId)
  )
    return "original-observed";
  return "different-observed";
}
