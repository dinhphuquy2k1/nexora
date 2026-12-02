import {
  CustomerStatus,
  type CustomerStatusCode,
} from "@nexora/shared/customer-status";
import { ShipmentError } from "./shipment";

export const SHIPMENT_ASSIGNMENT_MAX_BATCH = 100;

export const ShipmentCustomerAssignmentAction = {
  ASSIGNED: "ASSIGNED",
  REASSIGNED: "REASSIGNED",
  UNCHANGED: "UNCHANGED",
} as const;

export type ShipmentCustomerAssignmentActionCode =
  (typeof ShipmentCustomerAssignmentAction)[keyof typeof ShipmentCustomerAssignmentAction];

export interface ShipmentCustomerAssignmentCommand {
  readonly customerId: string;
  readonly shipments: readonly {
    id: string;
    expectedCustomerId: string | null;
  }[];
  readonly confirmReassignment: boolean;
}

export function planCustomerAssignment(
  target: { id: string; status: CustomerStatusCode },
  locked: readonly { id: string; customerId: string | null }[],
  command: ShipmentCustomerAssignmentCommand,
) {
  const current = new Map(locked.map((row) => [row.id, row.customerId]));
  if (
    current.size !== command.shipments.length ||
    command.shipments.some(({ id }) => !current.has(id))
  )
    throw new ShipmentError("NOT_FOUND");
  if (target.status !== CustomerStatus.ACTIVE)
    throw new ShipmentError("CUSTOMER_INACTIVE");
  const action = ShipmentCustomerAssignmentAction;
  const decisions = command.shipments.map(({ id, expectedCustomerId }) => {
    const customerId = current.get(id);
    if (customerId !== expectedCustomerId)
      throw new ShipmentError("SHIPMENT_CUSTOMER_ASSIGNMENT_CONFLICT");
    if (customerId === target.id)
      return { shipmentId: id, action: action.UNCHANGED };
    if (customerId === null) return { shipmentId: id, action: action.ASSIGNED };
    return { shipmentId: id, action: action.REASSIGNED };
  });
  if (
    !command.confirmReassignment &&
    decisions.some((item) => item.action === action.REASSIGNED)
  )
    throw new ShipmentError("CUSTOMER_REASSIGNMENT_CONFIRMATION_REQUIRED");
  return decisions;
}
