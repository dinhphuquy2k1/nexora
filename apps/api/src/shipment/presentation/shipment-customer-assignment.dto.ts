import { ApiProperty } from "@nestjs/swagger";
import {
  SHIPMENT_ASSIGNMENT_MAX_BATCH,
  ShipmentCustomerAssignmentAction,
} from "../domain/shipment-customer-assignment";
import { ShipmentCustomerSummaryDto } from "./shipment.dto";

class ShipmentAssignmentItemDto {
  @ApiProperty({ type: String, format: "uuid" })
  id!: string;

  @ApiProperty({ type: String, format: "uuid", nullable: true })
  expectedCustomerId!: string | null;
}

export class ShipmentCustomerAssignmentDto {
  @ApiProperty({ type: String, format: "uuid" })
  customerId!: string;

  @ApiProperty({
    type: [ShipmentAssignmentItemDto],
    minItems: 1,
    maxItems: SHIPMENT_ASSIGNMENT_MAX_BATCH,
  })
  shipments!: ShipmentAssignmentItemDto[];

  @ApiProperty({ type: Boolean })
  confirmReassignment!: boolean;
}

class ShipmentAssignmentOutcomeDto {
  @ApiProperty({ type: String, format: "uuid" })
  shipmentId!: string;

  @ApiProperty({ enum: Object.values(ShipmentCustomerAssignmentAction) })
  action!: string;
}

export class ShipmentCustomerAssignmentResultDto {
  @ApiProperty({ type: "integer", minimum: 0 })
  requestedCount!: number;

  @ApiProperty({ type: "integer", minimum: 0 })
  assignedCount!: number;

  @ApiProperty({ type: "integer", minimum: 0 })
  reassignedCount!: number;

  @ApiProperty({ type: "integer", minimum: 0 })
  unchangedCount!: number;

  @ApiProperty({ type: "integer", minimum: 0 })
  updatedCount!: number;

  @ApiProperty({ type: () => ShipmentCustomerSummaryDto })
  customer!: ShipmentCustomerSummaryDto;

  @ApiProperty({ type: [ShipmentAssignmentOutcomeDto] })
  results!: ShipmentAssignmentOutcomeDto[];
}
