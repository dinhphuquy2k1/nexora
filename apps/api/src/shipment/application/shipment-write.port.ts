import type {
  ShipmentCustomerAssignmentActionCode,
  ShipmentCustomerAssignmentCommand,
} from "../domain/shipment-customer-assignment";
import type { ShipmentCustomerSummary } from "./shipment-read.port";

export interface ShipmentCustomerAssignmentResult {
  requestedCount: number;
  assignedCount: number;
  reassignedCount: number;
  unchangedCount: number;
  updatedCount: number;
  customer: ShipmentCustomerSummary;
  results: {
    shipmentId: string;
    action: ShipmentCustomerAssignmentActionCode;
  }[];
}

export abstract class ShipmentWritePort {
  abstract assignCustomer(
    owner: string,
    actorId: string,
    command: ShipmentCustomerAssignmentCommand,
  ): Promise<ShipmentCustomerAssignmentResult>;
}
