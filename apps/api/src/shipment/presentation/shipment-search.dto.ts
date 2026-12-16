import { ApiPropertyOptional, ApiSchema } from "@nestjs/swagger";
import {
  LogisticsStage,
  ShipmentSearchLimits,
  ShipmentSearchOperators,
  ShipmentSearchPresets,
  ShipmentSearchQuickFilters,
  ShipmentWeightUnit,
  type LogisticsStageCode,
} from "@nexora/shared/shipment";
import { PaginationLimits } from "@nexora/shared/validation";
import type { SchemaObject } from "@nestjs/swagger/dist/interfaces/open-api-spec.interface";

type Field = keyof typeof ShipmentSearchOperators;
const decimal = { type: "string", pattern: "^-?(0|[1-9][0-9]*)(\\.[0-9]+)?$" };
const weightDecimal: SchemaObject = {
  ...decimal,
  description:
    "Non-negative decimal string. Up to 7 integer and 3 fractional digits. Negative zero normalizes to zero.",
};
const freightDecimal: SchemaObject = {
  ...decimal,
  description:
    "Non-negative decimal string. Up to 16 integer and 2 fractional digits. Negative zero normalizes to zero.",
};
const calendarDay = { type: "string", format: "date" };
const text = {
  type: "string",
  minLength: 1,
  maxLength: ShipmentSearchLimits.textLength,
  description: `Filter text uses at most ${ShipmentSearchLimits.textLength} UTF-16 code units.`,
};
const uuid = { type: "string", format: "uuid" } as const;

function priceSchema(range: boolean): SchemaObject {
  const bounds: Record<string, SchemaObject> = range
    ? { min: freightDecimal, max: freightDecimal }
    : { amount: freightDecimal };
  return {
    type: "object",
    additionalProperties: false,
    required: [...Object.keys(bounds), "currency", "unit"],
    properties: {
      ...bounds,
      currency: { type: "string", pattern: "^[A-Z]{3}$" },
      unit: { type: "string", enum: [ShipmentWeightUnit.KILOGRAM] },
    },
  };
}

function valueSchema(field: Field, operator: string): SchemaObject | null {
  if (operator === "isPresent" || operator === "isMissing") return null;
  if (operator === "preset")
    return { type: "string", enum: [...ShipmentSearchPresets] };
  if (field === "hasCustomer") return { type: "boolean" };
  if (field === "freightUnitPrice") return priceSchema(operator === "between");
  if (operator === "in" || operator === "notIn") {
    let items: SchemaObject = text;
    if (field === "customerId") items = uuid;
    if (field === "logisticsStage")
      items = { type: "string", enum: Object.values(LogisticsStage) };
    return {
      type: "array",
      minItems: 1,
      maxItems: ShipmentSearchLimits.totalValues,
      description: `At most ${ShipmentSearchLimits.setValues} distinct values after canonical normalization. All raw values, including duplicates, count toward the request operand limit.`,
      items,
    };
  }
  if (field === "trackingCode" || field === "productName") return text;
  const scalar = field === "weightKg" ? weightDecimal : calendarDay;
  if (operator === "between")
    return { type: "array", minItems: 2, maxItems: 2, items: scalar };
  return scalar;
}

function filterSchemas(): SchemaObject[] {
  const groups = new Map<
    string,
    { fields: string[]; operators: string[]; value: SchemaObject | null }
  >();
  for (const [field, operators] of Object.entries(ShipmentSearchOperators)) {
    const values = new Map<
      string,
      { operators: string[]; schema: SchemaObject | null }
    >();
    for (const operator of operators) {
      const schema = valueSchema(field as Field, operator);
      const key = JSON.stringify(schema);
      const existing = values.get(key);
      if (existing) existing.operators.push(operator);
      else values.set(key, { operators: [operator], schema });
    }
    for (const [key, { operators: applicable, schema }] of values) {
      const signature = JSON.stringify([key, applicable]);
      const existing = groups.get(signature);
      if (existing) existing.fields.push(field);
      else
        groups.set(signature, {
          fields: [field],
          operators: applicable,
          value: schema,
        });
    }
  }
  return [...groups.values()].map(({ fields, operators, value }) => ({
    type: "object",
    additionalProperties: false,
    required: value ? ["field", "operator", "value"] : ["field", "operator"],
    properties: {
      field: { type: "string", enum: fields },
      operator: { type: "string", enum: operators },
      ...(value ? { value } : {}),
    },
  }));
}

export function shipmentSearchFilterSchema() {
  return {
    type: "array" as const,
    maxItems: ShipmentSearchLimits.conditions,
    description: `At most ${ShipmentSearchLimits.conditions} raw conditions and ${ShipmentSearchLimits.totalValues} raw operands across filters. Range endpoints, freight currency and freight unit each count as operands.`,
    items: { oneOf: filterSchemas() },
  };
}

type WireValue =
  | string
  | boolean
  | string[]
  | { amount: string; currency: string; unit: "kg" }
  | { min: string; max: string; currency: string; unit: "kg" };
type WireFilter = {
  [F in Field]: {
    field: F;
    operator: (typeof ShipmentSearchOperators)[F][number];
    value?: WireValue;
  };
}[Field];

@ApiSchema({
  description:
    "Strict JSON object. The server rejects unknown properties. Page and pageSize are optional on the wire and default to 1 and 20.",
})
export class ShipmentSearchDto {
  @ApiPropertyOptional({
    type: "integer",
    minimum: 1,
    maximum: PaginationLimits.MAX_PAGE,
    default: PaginationLimits.DEFAULT_PAGE,
  })
  page?: number;

  @ApiPropertyOptional({
    type: "integer",
    minimum: 1,
    maximum: PaginationLimits.MAX_PAGE_SIZE,
    default: PaginationLimits.DEFAULT_PAGE_SIZE,
  })
  pageSize?: number;

  @ApiPropertyOptional({
    maxLength: 256,
    description: "At most 256 UTF-16 code units.",
  })
  q?: string;

  @ApiPropertyOptional({ enum: Object.values(LogisticsStage) })
  stage?: LogisticsStageCode;

  @ApiPropertyOptional({ enum: [...ShipmentSearchQuickFilters] })
  quickFilter?: (typeof ShipmentSearchQuickFilters)[number];

  @ApiPropertyOptional({
    ...uuid,
    description: "Exact same-owner Customer scope",
  })
  customerId?: string;

  @ApiPropertyOptional({
    maxLength: 256,
    description:
      "Literal tracking/item search requiring customerId and exclusive with q. At most 256 UTF-16 code units.",
  })
  shipmentQ?: string;

  @ApiPropertyOptional({
    enum: ["open"],
    description: "Returns CLAIM_FILTER_UNAVAILABLE",
  })
  claim?: "open";

  @ApiPropertyOptional(shipmentSearchFilterSchema())
  filters?: WireFilter[];
}
