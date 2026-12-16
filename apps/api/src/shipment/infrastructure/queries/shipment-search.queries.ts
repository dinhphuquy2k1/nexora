import { Prisma } from "@nexora/database";
import {
  ShipmentMilestoneCode,
  ShipmentSearchLimits,
} from "@nexora/shared/shipment";
import {
  type ShipmentSearchCondition,
  type ShipmentSearchDateField,
  type ShipmentSearchQuery,
} from "../../application/shipment-search-input";

import { invalid } from "../../domain/shipment";

const escaped = (value: string) => value.replace(/[\\%_]/g, "\\$&");

let unicodeMarks: string | undefined;
function nameExpression(column: Prisma.Sql) {
  // Compile Unicode Mark ranges once. Enumerating all marks in translate()
  // causes a per-character scan of the entire set on wide Shipment populations.
  if (unicodeMarks === undefined) {
    const ranges = [];
    let first: number | null = null;
    for (let code = 0; code <= 0x110000; code++) {
      if (code < 0x110000 && /\p{M}/u.test(String.fromCodePoint(code))) {
        first ??= code;
      } else if (first !== null) {
        const start = String.fromCodePoint(first);
        ranges.push(
          first === code - 1
            ? start
            : start + "-" + String.fromCodePoint(code - 1),
        );
        first = null;
      }
    }
    unicodeMarks = "[" + ranges.join("") + "]";
  }
  return Prisma.sql`
    replace(regexp_replace(normalize(lower(${column}), NFD) COLLATE "C", ${unicodeMarks}, '', 'g'), 'đ', 'd')
  `;
}

function itemMatch(predicate: Prisma.Sql) {
  return Prisma.sql`EXISTS (
    SELECT 1
    FROM shipment_items i
    WHERE i.shipment_id = s.id
      AND i.name <> ''
      AND ${predicate}
  )`;
}

export function shipmentSearch(
  q: ShipmentSearchQuery,
  owner: string,
): Prisma.Sql {
  const search = q.shipmentQ ?? q.q;
  if (!search) return Prisma.empty;
  const pattern = "%" + escaped(search) + "%";
  const tracking = Prisma.sql`s.tracking_code ILIKE ${pattern}`;
  if (q.shipmentQ !== undefined)
    return Prisma.sql`AND (${tracking} OR ${itemMatch(Prisma.sql`i.name ILIKE ${pattern}`)})`;

  const folded = nameExpression(Prisma.sql`${escaped(search)}::text`);
  const namePattern = Prisma.sql`('%' || NULLIF(${folded}, '') || '%')`;
  const phone = q.searchPhone
    ? Prisma.sql`OR c.phone_normalized = ${q.searchPhone}`
    : Prisma.empty;
  return Prisma.sql`AND (
    ${tracking}
    OR s.id IN (
      WITH visible_items AS MATERIALIZED (
        SELECT i.shipment_id, i.name
        FROM shipment_items i
        JOIN shipments text_owner ON text_owner.id = i.shipment_id
        WHERE text_owner.owner_user_id = ${owner}::uuid
          AND text_owner.sync_hidden_at IS NULL
          AND i.name <> ''
      ), distinct_names AS MATERIALIZED (
        SELECT DISTINCT name
        FROM visible_items
      )
      SELECT i.shipment_id
      FROM visible_items i
      JOIN distinct_names n ON n.name = i.name
      WHERE ${nameExpression(Prisma.sql`n.name`)} LIKE ${namePattern}
    )
    OR s.customer_id IN (
      SELECT c.id
      FROM customers c
      WHERE c.owner_user_id = ${owner}::uuid
        AND (
          ${nameExpression(Prisma.sql`c.name`)} LIKE ${namePattern}
          OR c.code ILIKE ${pattern}
          OR c.phone_normalized ILIKE ${pattern}
          ${phone}
        )
    )
  )`;
}

function ownedCustomer(predicate = Prisma.sql`TRUE`): Prisma.Sql {
  return Prisma.sql`EXISTS (
    SELECT 1
    FROM customers c
    WHERE c.id = s.customer_id
      AND c.owner_user_id = s.owner_user_id
      AND ${predicate}
  )`;
}

function linkedPredicate(linked: boolean): Prisma.Sql {
  return linked ? ownedCustomer() : Prisma.sql`s.customer_id IS NULL`;
}

export function shipmentLinkFilter(linked: boolean | undefined): Prisma.Sql {
  return linked === undefined
    ? Prisma.empty
    : Prisma.sql`AND ${linkedPredicate(linked)}`;
}

export function shipmentCustomerFilter(
  customerId: string | undefined,
): Prisma.Sql {
  if (!customerId) return Prisma.empty;
  return Prisma.sql`
    AND s.customer_id = ${customerId}::uuid
    AND ${ownedCustomer()}
  `;
}

const milestones = {
  originReceivedAt: ShipmentMilestoneCode.ORIGIN_RECEIVED,
  originDispatchedAt: ShipmentMilestoneCode.ORIGIN_DISPATCHED,
  destReceivedAt: ShipmentMilestoneCode.DEST_RECEIVED,
  destDispatchedAt: ShipmentMilestoneCode.DEST_DISPATCHED,
} as const;

function isMilestone(
  field: ShipmentSearchDateField,
): field is keyof typeof milestones {
  return Object.hasOwn(milestones, field);
}

function milestoneMatch(field: keyof typeof milestones, predicate: Prisma.Sql) {
  return Prisma.sql`EXISTS (
    SELECT 1
    FROM shipment_milestones m
    WHERE m.shipment_id = s.id
      AND m.milestone_code = ${milestones[field]}
      AND ${predicate}
  )`;
}

function dateColumn(field: ShipmentSearchDateField) {
  if (isMilestone(field)) return Prisma.sql`m.occurred_at`;
  if (field === "providerCreatedAt")
    return Prisma.sql`search_attributes.provider_created`;
  return Prisma.sql`s.last_synced_at`;
}

function dateMatch(field: ShipmentSearchDateField, predicate: Prisma.Sql) {
  return isMilestone(field) ? milestoneMatch(field, predicate) : predicate;
}

function defined(present: boolean, predicate: Prisma.Sql) {
  return present ? predicate : Prisma.sql`NOT (${predicate})`;
}

function numberColumn(field: "weightKg" | "freightUnitPrice") {
  if (field === "weightKg") return Prisma.sql`s.weight_kg`;
  return Prisma.sql`search_attributes.freight_amount`;
}

function compareNumber(
  field: Prisma.Sql,
  operator: Extract<ShipmentSearchCondition, { kind: "numeric" }>["operator"],
  amount: string,
  upper: string | undefined,
) {
  const value = Prisma.sql`${amount}::numeric`;
  switch (operator) {
    case "eq":
      return Prisma.sql`${field} = ${value}`;
    case "neq":
      return Prisma.sql`${field} <> ${value}`;
    case "gt":
      return Prisma.sql`${field} > ${value}`;
    case "gte":
      return Prisma.sql`${field} >= ${value}`;
    case "lt":
      return Prisma.sql`${field} < ${value}`;
    case "lte":
      return Prisma.sql`${field} <= ${value}`;
    case "between":
      return Prisma.sql`${field} BETWEEN ${value} AND ${upper}::numeric`;
  }
}

function compareText(
  column: Prisma.Sql,
  condition: Extract<ShipmentSearchCondition, { kind: "text" }>,
) {
  if (condition.operator === "eq" || condition.operator === "neq")
    return Prisma.sql`${column} = ${condition.value}`;
  const literal = escaped(condition.value);
  const start = condition.operator === "startsWith" ? "" : "%";
  const end = condition.operator === "endsWith" ? "" : "%";
  return Prisma.sql`${column} LIKE ${start + literal + end}`;
}

export async function normalizeShipmentSearchText(
  tx: Pick<Prisma.TransactionClient, "$queryRaw">,
  filters: ShipmentSearchQuery["filters"],
): Promise<ShipmentSearchQuery["filters"]> {
  const [normalized] = await normalizeShipmentSearchTextBatch(tx, [filters]);
  return normalized;
}

export async function normalizeShipmentSearchTextBatch(
  tx: Pick<Prisma.TransactionClient, "$queryRaw">,
  configurations: readonly ShipmentSearchQuery["filters"][],
): Promise<ShipmentSearchQuery["filters"][]> {
  const inputs: Prisma.Sql[] = [];
  const positions: { group: number; index: number }[] = [];
  configurations.forEach((filters, group) => {
    filters.forEach((condition, index) => {
      if (
        condition.kind !== "text" &&
        !(condition.kind === "set" && condition.field === "trackingCode")
      )
        return;
      const position = positions.length;
      positions.push({ group, index });
      const product = condition.field === "productName";
      const operands =
        condition.kind === "text" ? [condition.value] : condition.values;
      inputs.push(
        Prisma.sql`(${position}::int, ${product}::boolean, ${operands}::text[])`,
      );
    });
  });
  if (!inputs.length) return [...configurations];

  // PostgreSQL applies the same case and accent rules to operands and columns.
  const rows = await tx.$queryRaw<
    { position: number; values: string[] }[]
  >(Prisma.sql`
    SELECT c.position,
      array_agg(DISTINCT CASE WHEN c.product THEN ${nameExpression(Prisma.sql`operand.value`)}
        ELSE lower(operand.value) END) AS values
    FROM (
      VALUES ${Prisma.join(inputs)}
    ) AS c(position, product, operands)
    CROSS JOIN LATERAL unnest(c.operands) AS operand(value)
    GROUP BY c.position
  `);
  const normalized = configurations.map((filters) => [...filters]);
  const identities = configurations.map(() => new Set<string>());
  for (const { position, values } of rows) {
    const { group, index } = positions[position];
    const condition = normalized[group][index];
    if (condition.kind === "text") {
      if (!values[0]) invalid();
      normalized[group][index] = { ...condition, value: values[0] };
    } else if (condition.kind === "set") {
      if (values.length > ShipmentSearchLimits.setValues) invalid();
      normalized[group][index] = { ...condition, values: values.sort() };
    }
    const identity = JSON.stringify(normalized[group][index]);
    if (identities[group].has(identity)) invalid();
    identities[group].add(identity);
  }
  return normalized;
}

function timestampBoundary(value: Date) {
  const iso = value.toISOString();
  const text =
    value.getUTCFullYear() === 0
      ? `0001${iso.slice(4)} BC`
      : iso.replace(/^\+0*/, "");
  return Prisma.sql`${text}::timestamptz`;
}

function compile(condition: ShipmentSearchCondition): Prisma.Sql {
  switch (condition.kind) {
    case "link":
      return linkedPredicate(condition.linked);
    case "set": {
      const inclusion = condition.operator === "in";
      if (condition.field === "customerId") {
        const match = Prisma.sql`c.id = ANY(${condition.values}::uuid[])`;
        return ownedCustomer(defined(inclusion, match));
      }
      const column =
        condition.field === "trackingCode"
          ? Prisma.sql`lower(s.tracking_code)`
          : Prisma.sql`s.logistics_stage`;
      return defined(
        inclusion,
        Prisma.sql`${column} = ANY(${condition.values}::text[])`,
      );
    }
    case "text": {
      const positive =
        condition.operator !== "neq" && condition.operator !== "notContains";
      if (condition.field === "trackingCode") {
        return defined(
          positive,
          compareText(Prisma.sql`lower(s.tracking_code)`, condition),
        );
      }
      const match = itemMatch(
        compareText(nameExpression(Prisma.sql`i.name`), condition),
      );
      if (positive) return match;
      return Prisma.sql`${itemMatch(Prisma.sql`TRUE`)} AND NOT ${match}`;
    }
    case "presence": {
      if (condition.field === "productName")
        return defined(condition.present, itemMatch(Prisma.sql`TRUE`));
      if (
        condition.field === "weightKg" ||
        condition.field === "freightUnitPrice"
      )
        return defined(
          condition.present,
          Prisma.sql`${numberColumn(condition.field)} IS NOT NULL`,
        );
      const column = dateColumn(condition.field);
      return defined(
        condition.present,
        dateMatch(condition.field, Prisma.sql`${column} IS NOT NULL`),
      );
    }
    case "date": {
      const column = dateColumn(condition.field);
      const terms = [];
      if (condition.lower)
        terms.push(
          Prisma.sql`${column} >= ${timestampBoundary(condition.lower)}`,
        );
      if (condition.upper)
        terms.push(
          Prisma.sql`${column} < ${timestampBoundary(condition.upper)}`,
        );
      const range = defined(
        !condition.exclude,
        Prisma.sql`(${Prisma.join(terms, " AND ")})`,
      );
      return dateMatch(condition.field, range);
    }
    case "numeric": {
      const compare = compareNumber(
        numberColumn(condition.field),
        condition.operator,
        condition.amount,
        condition.upper,
      );
      if (condition.field === "weightKg") return compare;
      return Prisma.sql`search_attributes.freight_currency = ${condition.currency} AND ${compare}`;
    }
  }
}

export function shipmentAdvancedFilters(
  conditions: readonly ShipmentSearchCondition[],
) {
  if (!conditions.length) return Prisma.empty;
  return Prisma.sql`AND ${Prisma.join(
    conditions.map((condition) => Prisma.sql`(${compile(condition)})`),
    " AND ",
  )}`;
}
