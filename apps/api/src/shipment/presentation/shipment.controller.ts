import { OriginGuard } from "../../identity/presentation/origin.guard";
import {
  ShipmentCustomerAssignmentDto,
  ShipmentCustomerAssignmentResultDto,
} from "./shipment-customer-assignment.dto";
import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  Query,
  Req,
  UseGuards,
} from "@nestjs/common";
import { ApiResponse, ApiTags } from "@nestjs/swagger";
import type { Request } from "express";
import { ApiErrorDto } from "../../http";
import { ShipmentSearchDto } from "./shipment-search.dto";
import { ShipmentService } from "../application/shipment.service";
import {
  ShipmentHistoryQueryDto,
  ShipmentPageDto,
  ShipmentResponseDto,
  ShipmentHistoryPageDto,
} from "./shipment.dto";
type ActorRequest = Request & { user: { id: string } };
@ApiTags("Shipments")
@ApiResponse({ status: 400, type: ApiErrorDto })
@ApiResponse({ status: 401, type: ApiErrorDto })
@ApiResponse({ status: 500, type: ApiErrorDto })
@Controller("shipments")
export class ShipmentController {
  constructor(private readonly service: ShipmentService) {}
  @Post("customer-assignment")
  @UseGuards(OriginGuard)
  @HttpCode(200)
  @ApiResponse({ status: 200, type: ShipmentCustomerAssignmentResultDto })
  @ApiResponse({ status: 403, type: ApiErrorDto })
  @ApiResponse({ status: 404, type: ApiErrorDto })
  @ApiResponse({
    status: 409,
    type: ApiErrorDto,
    description:
      "Inactive Customer, stale assignment, or unconfirmed reassignment",
  })
  assignCustomer(
    @Req() req: ActorRequest,
    @Body() command: ShipmentCustomerAssignmentDto,
  ) {
    return this.service.assignCustomer(req.user, command);
  }
  @Post("search")
  @UseGuards(OriginGuard)
  @HttpCode(200)
  @ApiResponse({ status: 200, type: ShipmentPageDto })
  @ApiResponse({ status: 403, type: ApiErrorDto })
  @ApiResponse({ status: 413, type: ApiErrorDto })
  @ApiResponse({ status: 422, type: ApiErrorDto })
  search(@Req() req: ActorRequest, @Body() query: ShipmentSearchDto) {
    return this.service.search(req.user, query);
  }
  @Get(":id/history")
  @ApiResponse({ status: 200, type: ShipmentHistoryPageDto })
  @ApiResponse({ status: 404, type: ApiErrorDto })
  history(
    @Req() req: ActorRequest,
    @Param("id") id: string,
    @Query() query: ShipmentHistoryQueryDto,
  ) {
    return this.service.history(req.user, id, query);
  }
  @Get(":id")
  @ApiResponse({ status: 200, type: ShipmentResponseDto })
  @ApiResponse({ status: 404, type: ApiErrorDto })
  get(@Req() req: ActorRequest, @Param("id") id: string) {
    return this.service.get(req.user, id);
  }
}
