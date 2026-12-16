import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
} from "@nestjs/common";
import { ApiParam, ApiResponse, ApiTags } from "@nestjs/swagger";
import { ApiErrorDto } from "../../http";
import { OriginGuard } from "../../identity/presentation/origin.guard";
import type { SessionRequest } from "../../identity/presentation/session.guard";
import { FilterPreferenceService } from "../application/filter-preference.service";
import {
  CreateFilterPreferenceDto,
  FilterPreferenceDeleteQueryDto,
  FilterPreferenceListQueryDto,
  FilterPreferencePageDto,
  FilterPreferenceResponseDto,
  ReplaceFilterPreferenceDto,
} from "./filter-preference.dto";

function actor(req: SessionRequest) {
  return { userId: req.user.id, sessionId: req.sessionId };
}

@ApiTags("Filter Preferences")
@ApiResponse({ status: 400, type: ApiErrorDto })
@ApiResponse({ status: 401, type: ApiErrorDto })
@ApiResponse({ status: 500, type: ApiErrorDto })
@Controller("filter-preferences")
export class FilterPreferenceController {
  constructor(private readonly service: FilterPreferenceService) {}

  @Post()
  @UseGuards(OriginGuard)
  @ApiResponse({ status: 201, type: FilterPreferenceResponseDto })
  @ApiResponse({ status: 403, type: ApiErrorDto })
  @ApiResponse({ status: 413, type: ApiErrorDto })
  create(@Req() req: SessionRequest, @Body() body: CreateFilterPreferenceDto) {
    return this.service.create(actor(req), body);
  }

  @Get()
  @ApiResponse({ status: 200, type: FilterPreferencePageDto })
  list(
    @Req() req: SessionRequest,
    @Query() query: FilterPreferenceListQueryDto,
  ) {
    return this.service.list(actor(req), query);
  }

  @Get(":id")
  @ApiParam({ name: "id", schema: { type: "string", format: "uuid" } })
  @ApiResponse({ status: 200, type: FilterPreferenceResponseDto })
  @ApiResponse({ status: 404, type: ApiErrorDto })
  get(@Req() req: SessionRequest, @Param("id") id: string) {
    return this.service.get(actor(req), id);
  }

  @Put(":id")
  @UseGuards(OriginGuard)
  @ApiParam({ name: "id", schema: { type: "string", format: "uuid" } })
  @ApiResponse({ status: 200, type: FilterPreferenceResponseDto })
  @ApiResponse({ status: 403, type: ApiErrorDto })
  @ApiResponse({ status: 404, type: ApiErrorDto })
  @ApiResponse({ status: 409, type: ApiErrorDto })
  @ApiResponse({ status: 413, type: ApiErrorDto })
  replace(
    @Req() req: SessionRequest,
    @Param("id") id: string,
    @Body() body: ReplaceFilterPreferenceDto,
  ) {
    return this.service.replace(actor(req), id, body);
  }

  @Delete(":id")
  @HttpCode(204)
  @UseGuards(OriginGuard)
  @ApiParam({ name: "id", schema: { type: "string", format: "uuid" } })
  @ApiResponse({ status: 204 })
  @ApiResponse({ status: 403, type: ApiErrorDto })
  @ApiResponse({ status: 404, type: ApiErrorDto })
  @ApiResponse({ status: 409, type: ApiErrorDto })
  delete(
    @Req() req: SessionRequest,
    @Param("id") id: string,
    @Query() query: FilterPreferenceDeleteQueryDto,
  ) {
    return this.service.delete(actor(req), id, query);
  }
}
