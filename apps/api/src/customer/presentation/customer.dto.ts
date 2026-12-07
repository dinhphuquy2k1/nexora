import {
  ApiProperty,
  ApiPropertyOptional,
  OmitType,
  PartialType,
} from "@nestjs/swagger";
import {
  CustomerStatus,
  PaginationLimits,
  type CustomerStatusCode,
} from "@nexora/shared";
import {
  CUSTOMER_VALIDATION_CODES,
  CUSTOMER_VALIDATION_FIELDS,
  type CustomerValidationIssue,
} from "@nexora/shared/validation";
import { ApiErrorDto } from "../../http";

export class CustomerValidationIssueDto implements CustomerValidationIssue {
  @ApiProperty({ enum: CUSTOMER_VALIDATION_FIELDS })
  field!: CustomerValidationIssue["field"];

  @ApiProperty({ enum: CUSTOMER_VALIDATION_CODES })
  code!: CustomerValidationIssue["code"];
}

export class CustomerCreateValidationErrorDto extends ApiErrorDto {
  @ApiPropertyOptional({
    type: [CustomerValidationIssueDto],
    minItems: 1,
    maxItems: CUSTOMER_VALIDATION_FIELDS.length,
    description:
      "Allowlisted validation issues for recognized Create Customer fields",
  })
  issues?: CustomerValidationIssueDto[];
}

export class AddressInputDto {
  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 100 })
  label?: string | null;
  @ApiPropertyOptional({
    minLength: 1,
    maxLength: 200,
    description: "Defaults to current customer name on create",
  })
  recipientName?: string;
  @ApiPropertyOptional({
    minLength: 1,
    maxLength: 64,
    description: "Validated phone; defaults to customer phone on create",
  })
  recipientPhone?: string;
  @ApiPropertyOptional({
    minLength: 2,
    maxLength: 2,
    default: "VN",
    description: "ISO3166-1 alpha-2",
  })
  countryCode?: string;
  @ApiProperty({ minLength: 1, maxLength: 2000 }) addressText!: string;
}
export class AddressPatchDto extends PartialType(AddressInputDto) {}
export class CreateCustomerDto {
  @ApiProperty({ minLength: 1, maxLength: 200 }) name!: string;
  @ApiProperty({
    minLength: 1,
    maxLength: 64,
    description: "Valid national VN or international phone; stored E.164",
  })
  phone!: string;
  @ApiPropertyOptional({
    type: String,
    nullable: true,
    format: "email",
    maxLength: 254,
  })
  email?: string | null;
  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 5000 })
  note?: string | null;
  @ApiProperty({ type: AddressInputDto }) address!: AddressInputDto;
}
export class PatchCustomerDto extends PartialType(
  OmitType(CreateCustomerDto, ["address"] as const),
) {
  @ApiPropertyOptional({ enum: Object.values(CustomerStatus) })
  status?: CustomerStatusCode;
}
export class CustomerSummaryDto {
  @ApiProperty({ format: "uuid" }) id!: string;
  @ApiProperty({ example: "KH000001" }) code!: string;
  @ApiProperty() name!: string;
  @ApiProperty({ example: "+84912345678" }) phone!: string;
  @ApiProperty({ type: String, nullable: true }) email!: string | null;
  @ApiProperty({ type: String, nullable: true }) note!: string | null;
  @ApiProperty({ enum: Object.values(CustomerStatus) })
  status!: CustomerStatusCode;
  @ApiProperty({
    type: String,
    description: "Vietnamese display label derived from status",
  })
  statusLabel!: string;
  @ApiProperty({ format: "date-time" }) createdAt!: string;
  @ApiProperty({ format: "date-time" }) updatedAt!: string;
}
export class CustomerAddressDto {
  @ApiProperty({ format: "uuid" }) id!: string;
  @ApiProperty({ type: String, nullable: true }) label!: string | null;
  @ApiProperty() recipientName!: string;
  @ApiProperty() recipientPhone!: string;
  @ApiProperty() countryCode!: string;
  @ApiProperty() addressText!: string;
  @ApiProperty() isDefault!: boolean;
  @ApiProperty({ format: "date-time" }) createdAt!: string;
  @ApiProperty({ format: "date-time" }) updatedAt!: string;
}
export class CustomerDetailDto extends CustomerSummaryDto {
  @ApiProperty({ type: [CustomerAddressDto] }) addresses!: CustomerAddressDto[];
}
export class CustomerResponseDto {
  @ApiProperty({ type: CustomerDetailDto }) customer!: CustomerDetailDto;
}
export class AddressResponseDto {
  @ApiProperty({ type: CustomerAddressDto }) address!: CustomerAddressDto;
}
export class CustomerPaginationDto {
  @ApiProperty() page!: number;
  @ApiProperty() pageSize!: number;
  @ApiProperty() total!: number;
  @ApiProperty() totalPages!: number;
}
export class CustomerStatsDto {
  @ApiProperty({ type: "integer", minimum: 0 }) total!: number;
  @ApiProperty({ type: "integer", minimum: 0 }) active!: number;
  @ApiProperty({ type: "integer", minimum: 0 }) inactive!: number;
}
export class CustomersResponseDto {
  @ApiProperty({ type: CustomerStatsDto }) stats!: CustomerStatsDto;
  @ApiProperty({ type: [CustomerSummaryDto] }) customers!: CustomerSummaryDto[];
  @ApiProperty({ type: CustomerPaginationDto })
  pagination!: CustomerPaginationDto;
}
export class CustomerListQueryDto {
  @ApiPropertyOptional({ type: "integer", minimum: 1, default: 1 })
  page?: string;
  @ApiPropertyOptional({
    type: "integer",
    minimum: 1,
    maximum: 100,
    default: PaginationLimits.DEFAULT_PAGE_SIZE,
  })
  pageSize?: string;
  @ApiPropertyOptional({ maxLength: 200 }) q?: string;
  @ApiPropertyOptional({ enum: Object.values(CustomerStatus) })
  status?: CustomerStatusCode;
  @ApiPropertyOptional({
    minLength: 1,
    maxLength: 64,
    description: "Exact match after phone normalization",
  })
  phone?: string;
}
export class DefaultAddressDto {
  @ApiProperty({ format: "uuid" }) addressId!: string;
}
export class AddressDeletedDto {
  @ApiProperty({ enum: [true] }) success!: boolean;
}
