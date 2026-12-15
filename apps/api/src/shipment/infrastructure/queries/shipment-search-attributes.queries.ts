import { Prisma } from "@nexora/database";
import { ShipmentWeightUnit } from "@nexora/shared/shipment";
import { CARRIER_PROVIDER_MAX_LENGTH } from "../../../carrier/domain/carrier";
import type { ShipmentSearchCondition } from "../../application/shipment-search-input";

/** JS string limits count supplementary code points as two UTF-16 units. */
function validText(json: Prisma.Sql, text: Prisma.Sql, max: number) {
  const supplementary =
    "[^" +
    String.fromCodePoint(0x10000) +
    "-" +
    String.fromCodePoint(0x10ffff) +
    "]";
  return Prisma.sql`
    jsonb_typeof(${json}) = 'string'
    AND char_length(${text}) > 0
    AND char_length(${text}) + char_length(regexp_replace(${text} COLLATE "C", ${supplementary}, '', 'g')) <= ${max}
  `;
}

/** Mirrors the entire v1 parser before projecting either searchable attribute. */
export function shipmentSearchAttributes(
  conditions: readonly ShipmentSearchCondition[],
) {
  if (
    !conditions.some(
      (condition) =>
        "field" in condition &&
        (condition.field === "providerCreatedAt" ||
          condition.field === "freightUnitPrice"),
    )
  )
    return Prisma.empty;

  const schemaKeys = ["schemaVersion", "provider", "values"];
  const valueKeys = [
    "originWarehouseId",
    "freightUnitPrice",
    "providerCreatedAt",
    "lastMileMethod",
  ];
  const priceKeys = ["amount", "currency", "unit"];
  const amountPattern = "^-?(0|[1-9][0-9]{0,15})(\\.[0-9]{1,2})?$";
  const datePattern =
    "^[0-9]{4}-[0-9]{2}-[0-9]{2}T([01][0-9]|2[0-3]):[0-5][0-9]:[0-5][0-9](\\.[0-9]{1,3})?Z$";
  const attributes = Prisma.sql`s.provider_attributes`;
  const values = Prisma.sql`s.provider_attributes->'values'`;
  const price = Prisma.sql`(${values})->'freightUnitPrice'`;
  const provider = Prisma.sql`s.provider_attributes->>'provider'`;
  const created = Prisma.sql`(${values})->>'providerCreatedAt'`;
  const amount = Prisma.sql`(${price})->>'amount'`;
  const currency = Prisma.sql`(${price})->>'currency'`;
  const warehouse = Prisma.sql`(${values})->>'originWarehouseId'`;
  const lastMile = Prisma.sql`(${values})->>'lastMileMethod'`;
  const validWarehouse = validText(
    Prisma.sql`(${values})->'originWarehouseId'`,
    warehouse,
    128,
  );
  const validLastMile = validText(
    Prisma.sql`(${values})->'lastMileMethod'`,
    lastMile,
    128,
  );
  const validProvider = validText(
    Prisma.sql`${attributes}->'provider'`,
    provider,
    CARRIER_PROVIDER_MAX_LENGTH,
  );
  const validPrice = Prisma.sql`
    CASE WHEN jsonb_typeof(${price}) = 'object'
      THEN (${price}) - ${priceKeys}::text[] = '{}'::jsonb
        AND jsonb_typeof((${price})->'amount') = 'string'
        AND jsonb_typeof((${price})->'currency') = 'string'
        AND jsonb_typeof((${price})->'unit') = 'string'
        AND (${price})->>'unit' = ${ShipmentWeightUnit.KILOGRAM}
        AND ${currency} COLLATE "C" ~ '^[A-Z]{3}$'
        AND CASE WHEN ${amount} COLLATE "C" ~ ${amountPattern}
          THEN (${amount})::numeric >= 0 ELSE FALSE END
      ELSE FALSE
    END
  `;
  // JSONB adds formatting spaces. Sum byte lengths of the normalized compact
  // JSON fields as the domain parser does, including padded amount and date.
  const normalizedSize = Prisma.sql`
    octet_length('{"schemaVersion":1,"provider":,"values":{}}') + octet_length(to_json(${provider})::text)
    + CASE WHEN (${values}) ? 'originWarehouseId'
      THEN 1 + octet_length('"originWarehouseId":') + octet_length(to_json(${warehouse})::text) ELSE 0 END
    + CASE WHEN (${values}) ? 'lastMileMethod'
      THEN 1 + octet_length('"lastMileMethod":') + octet_length(to_json(${lastMile})::text) ELSE 0 END
    + CASE WHEN (${values}) ? 'providerCreatedAt'
      THEN 1 + octet_length('"providerCreatedAt":') + 26 ELSE 0 END
    + CASE WHEN (${values}) ? 'freightUnitPrice'
      THEN 1 + octet_length('"freightUnitPrice":{"amount":"","currency":"XXX","unit":"kg"}')
        + char_length(split_part(ltrim(${amount}, '-'), '.', 1)) + 3 ELSE 0 END
    - 1
  `;
  // Provider-filtered pages and counts share this join. A rejected envelope
  // is ineligible, while genuinely absent attributes can match isMissing.
  return Prisma.sql`
    CROSS JOIN LATERAL (
      SELECT CASE
        WHEN jsonb_typeof(${attributes}) = 'object' AND jsonb_typeof(${values}) = 'object'
        THEN CASE WHEN
          (${attributes} - ${schemaKeys}::text[]) = '{}'::jsonb
          AND ${attributes}->'schemaVersion' = '1'::jsonb
          AND ${validProvider}
          AND ${provider} = s.provider
          AND ((${values}) - ${valueKeys}::text[]) = '{}'::jsonb
          AND ${values} <> '{}'::jsonb
          AND (NOT ((${values}) ? 'originWarehouseId') OR (${validWarehouse}))
          AND (NOT ((${values}) ? 'lastMileMethod') OR (${validLastMile}))
          AND (NOT ((${values}) ? 'providerCreatedAt') OR (
            jsonb_typeof((${values})->'providerCreatedAt') = 'string'
            AND ${created} COLLATE "C" ~ ${datePattern}
            AND left(${created}, 4) <> '0000'
            AND pg_input_is_valid(${created}, 'timestamp with time zone')
          ))
          AND (NOT ((${values}) ? 'freightUnitPrice') OR (${validPrice}))
        THEN CASE WHEN ${normalizedSize} <= 1024 THEN ${values} END END
      END AS checked
    ) valid_attributes
    CROSS JOIN LATERAL (
      SELECT
        (valid_attributes.checked->>'providerCreatedAt')::timestamptz AS provider_created,
        (valid_attributes.checked #>> '{freightUnitPrice,amount}')::numeric AS freight_amount,
        valid_attributes.checked #>> '{freightUnitPrice,currency}' AS freight_currency
      WHERE ${attributes} IS NULL
        OR valid_attributes.checked IS NOT NULL
    ) search_attributes
  `;
}
