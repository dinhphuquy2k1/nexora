import { ApiPropertyOptional } from "@nestjs/swagger";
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
const calendarDay = { type: "string", format: "date" };
const text = {
  type: "string",
  minLength: 1,
  maxLength: ShipmentSearchLimits.textLength,
};
const uuid = { type: "string", format: "uuid" } as const;

function priceSchema(range: boolean): SchemaObject {
  const bounds: Record<string, SchemaObject> = range
    ? { min: decimal, max: decimal }
    : { amount: decimal };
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
      items,
    };
  }
  if (field === "trackingCode" || field === "productName") return text;
  const scalar = field === "weightKg" ? decimal : calendarDay;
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

  @ApiPropertyOptional({ maxLength: 256 })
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
      "Literal tracking/item search requiring customerId and exclusive with q",
  })
  shipmentQ?: string;

  @ApiPropertyOptional({
    enum: ["open"],
    description: "Returns CLAIM_FILTER_UNAVAILABLE",
  })
  claim?: "open";

  @ApiPropertyOptional({
    type: "array",
    maxItems: ShipmentSearchLimits.conditions,
    items: { oneOf: filterSchemas() },
  })
  filters?: WireFilter[];
}
