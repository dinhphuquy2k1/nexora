import { ApiProperty, ApiPropertyOptional, ApiSchema } from "@nestjs/swagger";
import { PaginationLimits } from "@nexora/shared/validation";
import { ShipmentSearchQuickFilters } from "@nexora/shared/shipment";
import { shipmentSearchFilterSchema } from "../../shipment/presentation/shipment-search.dto";
import { ShipmentPaginationDto } from "../../shipment/presentation/shipment.dto";
import {
  FILTER_FEATURE,
  FILTER_NAME_MAX_LENGTH,
  FILTER_REVISION_MAX,
} from "../domain/filter-preference";

const name = {
  maxLength: FILTER_NAME_MAX_LENGTH,
  minLength: 1,
  description: "Trimmed nonblank name. Duplicate names are allowed.",
};
const feature = { enum: [FILTER_FEATURE] };
const revision = {
  type: "integer",
  minimum: 1,
  maximum: FILTER_REVISION_MAX,
} as const;
const configuration = {
  type: "object" as const,
  additionalProperties: false,
  properties: {
    q: {
      type: "string" as const,
      maxLength: 256,
      description: "Up to 256 UTF-16 code units.",
    },
    quickFilter: {
      type: "string" as const,
      enum: [...ShipmentSearchQuickFilters],
    },
    filters: shipmentSearchFilterSchema(),
  },
  description:
    "Shipment Search wire criteria. All fields are optional and date presets are stored as codes.",
};

@ApiSchema({ description: "Strict request. Unknown properties are rejected." })
export class CreateFilterPreferenceDto {
  @ApiProperty(feature) feature!: typeof FILTER_FEATURE;
  @ApiProperty(name) name!: string;
  @ApiProperty(configuration) configuration!: unknown;
}

@ApiSchema({
  description: "Full replacement. Unknown properties are rejected.",
})
export class ReplaceFilterPreferenceDto {
  @ApiProperty(revision) expectedRevision!: number;
  @ApiProperty(name) name!: string;
  @ApiProperty(configuration) configuration!: unknown;
}

export class FilterPreferenceListQueryDto {
  @ApiProperty(feature) feature!: typeof FILTER_FEATURE;
  @ApiPropertyOptional({
    type: "integer",
    minimum: 1,
    default: PaginationLimits.DEFAULT_PAGE,
    maximum: PaginationLimits.MAX_PAGE,
  })
  page?: number;
  @ApiPropertyOptional({
    type: "integer",
    minimum: 1,
    default: PaginationLimits.DEFAULT_PAGE_SIZE,
    maximum: PaginationLimits.MAX_PAGE_SIZE,
  })
  pageSize?: number;
}

export class FilterPreferenceDeleteQueryDto {
  @ApiProperty(revision) expectedRevision!: number;
}

export class FilterPreferenceDto {
  @ApiProperty({ format: "uuid" }) id!: string;
  @ApiProperty(feature) feature!: typeof FILTER_FEATURE;
  @ApiProperty(name) name!: string;
  @ApiProperty({ type: "integer", enum: [1] }) schemaVersion!: number;
  @ApiProperty(configuration) configuration!: unknown;
  @ApiProperty(revision) revision!: number;
  @ApiProperty({ type: "string", format: "date-time" }) createdAt!: string;
  @ApiProperty({ type: "string", format: "date-time" }) updatedAt!: string;
}

export class FilterPreferenceResponseDto {
  @ApiProperty({ type: FilterPreferenceDto }) preference!: FilterPreferenceDto;
}

export class FilterPreferencePageDto {
  @ApiProperty({ type: [FilterPreferenceDto] })
  preferences!: FilterPreferenceDto[];
  @ApiProperty({ type: ShipmentPaginationDto })
  pagination!: ShipmentPaginationDto;
}
