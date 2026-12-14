import type { ShipmentSearchQuery } from "../application/shipment-search-input";
import { shipmentSearchAttributes } from "./queries/shipment-search-attributes.queries";
import { isCustomerStatus } from "@nexora/shared";
import {
  planCustomerAssignment,
  ShipmentCustomerAssignmentAction,
  type ShipmentCustomerAssignmentCommand,
} from "../domain/shipment-customer-assignment";
import type {
  ShipmentCustomerAssignmentResult,
  ShipmentWritePort,
} from "../application/shipment-write.port";
import {
  shipmentLinkFilter,
  shipmentSearch,
  normalizeShipmentSearchText,
  shipmentAdvancedFilters,
  shipmentCustomerFilter,
} from "./queries/shipment-search.queries";
import { createDatabase, Prisma, type PrismaClient } from "@nexora/database";
import {
  LogisticsStage,
  ShipmentChargeCode as C,
  ShipmentMilestoneCode as M,
  ShipmentServiceCode as S,
  type LogisticsStageCode,
} from "@nexora/shared/shipment";
import { UserStatus } from "../../identity/domain/user-policy";
import {
  ShipmentError,
  parseShipmentProviderAttributes,
} from "../domain/shipment";
import {
  ShipmentReadPort,
  type ShipmentPageQuery,
  type ShipmentSummary,
  type ShipmentCustomerSummary,
  type ShipmentDetail,
  type ShipmentChargeView,
  type ShipmentHistoryView,
  type ShipmentMilestoneView,
  type ShipmentItemView,
  type ShipmentServiceView,
  type ShipmentServiceSummary,
  type ShipmentChargeSummary,
  type ShipmentMilestoneSummary,
  type Pagination,
} from "../application/shipment-read.port";
type RootSummary = Omit<
  ShipmentSummary,
  | "chargeSummary"
  | "milestoneSummary"
  | "itemSummary"
  | "serviceSummary"
  | "freightUnitPrice"
> & { providerAttributes: unknown };
type ChargeGroup = {
  shipmentId: string;
  chargeCode: string;
  count: number;
  amount: string | null;
  currency: string | null;
};
type MilestoneGroup = Pick<
  ShipmentMilestoneView,
  "milestoneCode" | "occurredAt" | "locationName"
> & { shipmentId: string };
const summary = Prisma.raw(`
  s.actual_package_count AS "actualPackageCount",
  s.destination_warehouse AS "destinationWarehouse",
  s.provider_attributes AS "providerAttributes",
  s.id AS "id",
  s.code AS "code",
  s.tracking_code AS "trackingCode",
  s.shipment_kind AS "shipmentKind",
  s.provider AS "provider",
  s.logistics_stage AS "logisticsStage",
  s.provider_status AS "providerStatus",
  s.provider_claim_status AS "providerClaimStatus",
  s.customer_id AS "customerId",
  CASE WHEN c.id IS NOT NULL THEN
    jsonb_build_object('id', c.id, 'code', c.code, 'name', c.name, 'status', c.status)
  END AS customer,
  s.total_amount::text AS "totalAmount",
  s.total_currency AS "totalCurrency",
  s.created_at AS "createdAt",
  s.updated_at AS "updatedAt",
  s.origin_warehouse AS "originWarehouse",
  s.weight_kg::text AS "weightKg",
  s.package_count AS "packageCount",
  s.item_count AS "itemCount",
  s.declared_value::text AS "declaredValue",
  s.declared_currency AS "declaredCurrency"
`);
const customerJoin = Prisma.sql`
  LEFT JOIN customers c
    ON c.id = s.customer_id
    AND c.owner_user_id = s.owner_user_id
`;
function checkedCustomer<T extends ShipmentCustomerSummary>(customer: T): T {
  if (!isCustomerStatus(customer.status))
    throw new Error("Invalid stored Customer status");
  return customer;
}
const detail = Prisma.sql`
  ${summary},
  ${Prisma.raw(`
    s.provider_paid_amount::text AS "providerPaidAmount",
    s.provider_remaining_amount::text AS "providerRemainingAmount",
    s.provider_paid_at AS "providerPaidAt",
    s.service_level AS "serviceLevel",
    s.exchange_rate::text AS "exchangeRate",
    s.exchange_rate_at AS "exchangeRateAt",
    s.provider_updated_at AS "providerUpdatedAt",
    s.last_synced_at AS "lastSyncedAt",
    s.assignee_user_id AS "assigneeUserId",
    s.internal_note AS "internalNote"
  `)}
`;
function attributes(row: {
  providerAttributes: unknown;
  provider: string | null;
}) {
  try {
    return (
      parseShipmentProviderAttributes(row.providerAttributes, row.provider)
        ?.values ?? {}
    );
  } catch {
    throw new Error("Invalid stored Shipment attributes");
  }
}
function rootProjection<
  T extends {
    providerAttributes: unknown;
    provider: string | null;
    customerId: string | null;
    customer: ShipmentCustomerSummary | null;
  },
>(row: T, selected = attributes(row)) {
  if (row.customerId !== null && !row.customer)
    throw new Error("Inconsistent stored Shipment Customer ownership");
  if (row.customer) checkedCustomer(row.customer);
  const { providerAttributes: _private, ...root } = row;
  void _private;
  return { ...root, freightUnitPrice: selected.freightUnitPrice ?? null };
}
function chargeSummary(
  rows: Pick<ChargeGroup, "chargeCode" | "count" | "amount" | "currency">[],
): ShipmentChargeSummary {
  const amount = (code: string) => {
    const row = rows.find((r) => r.chargeCode === code);
    if (!row) return { state: "NONE" as const, amount: null, currency: null };
    if (row.count !== 1)
      return { state: "MULTIPLE" as const, amount: null, currency: null };
    return {
      state: "SINGLE" as const,
      amount: row.amount,
      currency: row.currency,
    };
  };
  const has = (code: string) => rows.some((r) => r.chargeCode === code);
  return {
    unitPrice: amount(C.UNIT_PRICE),
    domesticShipping: amount(C.DOMESTIC_SHIPPING),
    insurance: amount(C.INSURANCE),
    counting: amount(C.COUNTING),
    woodPacking: amount(C.WOOD_PACKING),
    bubbleWrap: amount(C.BUBBLE_WRAP),
    hasInsurance: has(C.INSURANCE),
    hasCounting: has(C.COUNTING),
    hasWoodPacking: has(C.WOOD_PACKING),
    hasBubbleWrap: has(C.BUBBLE_WRAP),
  };
}
function serviceSummary(
  rows: Pick<ShipmentServiceView, "serviceCode" | "enabled">[],
): ShipmentServiceSummary {
  const value = (code: string) =>
    rows.find((row) => row.serviceCode === code)?.enabled ?? null;
  return {
    insurance: value(S.INSURANCE),
    counting: value(S.COUNTING),
    fragileGoods: value(S.FRAGILE_GOODS),
    foam: value(S.FOAM),
  };
}
function milestoneSummary(
  rows: Pick<MilestoneGroup, "milestoneCode" | "occurredAt" | "locationName">[],
): ShipmentMilestoneSummary {
  const entry = (code: string) => rows.find((r) => r.milestoneCode === code);
  return {
    originReceivedAt: entry(M.ORIGIN_RECEIVED)?.occurredAt ?? null,
    originDispatchedAt: entry(M.ORIGIN_DISPATCHED)?.occurredAt ?? null,
    destReceivedAt: entry(M.DEST_RECEIVED)?.occurredAt ?? null,
    destDispatchedAt: entry(M.DEST_DISPATCHED)?.occurredAt ?? null,
    destWarehouse: entry(M.DEST_RECEIVED)?.locationName ?? null,
  };
}
function groupByShipment<T extends { shipmentId: string }>(
  rows: T[],
): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const row of rows) {
    const group = groups.get(row.shipmentId) ?? [];
    group.push(row);
    groups.set(row.shipmentId, group);
  }
  return groups;
}
function pagination(q: ShipmentPageQuery, total: number): Pagination {
  return {
    page: q.page,
    pageSize: q.pageSize,
    total,
    totalPages: Math.ceil(total / q.pageSize),
  };
}
export class ShipmentAdapter
  extends ShipmentReadPort
  implements ShipmentWritePort
{
  private instance?: PrismaClient;
  constructor(private readonly url: string) {
    super();
  }
  get client(): PrismaClient {
    return (this.instance ??= createDatabase(this.url));
  }
  async close() {
    await this.instance?.$disconnect();
  }
  async onApplicationShutdown() {
    await this.close();
  }
  private transaction<T>(
    owner: string,
    fn: (tx: Prisma.TransactionClient) => Promise<T>,
    search = false,
  ): Promise<T> {
    return this.client.$transaction(
      async (tx) => {
        if (search)
          await tx.$queryRaw`
          SELECT
            set_config('lock_timeout', '3s', true),
            set_config('statement_timeout', '4s', true)
        `;
        // Same exclusive actor-read lock as Customer; serializes page/counts with worker actor locks.
        const actor = await tx.$queryRaw<{ status: string }[]>`
        SELECT status
        FROM users
        WHERE id = ${owner}::uuid
        FOR UPDATE
      `;
        if (actor[0]?.status !== UserStatus.ACTIVE)
          throw new ShipmentError("UNAUTHORIZED");
        return fn(tx);
      },
      search ? { timeout: 8000 } : undefined,
    );
  }
  async assignCustomer(
    owner: string,
    actorId: string,
    command: ShipmentCustomerAssignmentCommand,
  ): Promise<ShipmentCustomerAssignmentResult> {
    return this.transaction(owner, async (tx) => {
      // Serialize eligibility with Customer mutations under the existing owner lock.
      const [target] = await tx.$queryRaw<ShipmentCustomerSummary[]>`
        SELECT id, code, name, status
        FROM customers
        WHERE id = ${command.customerId}::uuid
          AND owner_user_id = ${owner}::uuid
        FOR UPDATE
      `;
      if (!target) throw new ShipmentError("NOT_FOUND");
      const customer = checkedCustomer(target);
      const ids = command.shipments.map(({ id }) => id);
      // Stable root order preserves lock ordering when a batch overlaps other writes.
      const locked = await tx.$queryRaw<
        { id: string; customerId: string | null }[]
      >`
        SELECT id, customer_id AS "customerId"
        FROM shipments
        WHERE owner_user_id = ${owner}::uuid
          AND sync_hidden_at IS NULL
          AND id = ANY(${ids}::uuid[])
        ORDER BY id
        FOR UPDATE
      `;
      const results = planCustomerAssignment(customer, locked, command);
      const counts = { ASSIGNED: 0, REASSIGNED: 0, UNCHANGED: 0 };
      const changedIds = [];
      for (const item of results) {
        counts[item.action]++;
        if (item.action !== ShipmentCustomerAssignmentAction.UNCHANGED)
          changedIds.push(item.shipmentId);
      }
      if (changedIds.length) {
        const updated = await tx.$queryRaw<{ id: string }[]>`
          UPDATE shipments
          SET customer_id = ${customer.id}::uuid,
              updated_by_user_id = ${actorId}::uuid,
              updated_at = clock_timestamp()
          WHERE owner_user_id = ${owner}::uuid
            AND sync_hidden_at IS NULL
            AND id = ANY(${changedIds}::uuid[])
            AND customer_id IS DISTINCT FROM ${customer.id}::uuid
          RETURNING id
        `;
        const returned = new Set(updated.map(({ id }) => id));
        if (
          returned.size !== changedIds.length ||
          changedIds.some((id) => !returned.has(id))
        )
          throw new Error("Incomplete Shipment Customer assignment");
      }
      return {
        requestedCount: results.length,
        assignedCount: counts.ASSIGNED,
        reassignedCount: counts.REASSIGNED,
        unchangedCount: counts.UNCHANGED,
        updatedCount: changedIds.length,
        customer,
        results,
      };
    });
  }
  search(owner: string, q: ShipmentSearchQuery) {
    const attributes = shipmentSearchAttributes(q.filters);
    return this.transaction(
      owner,
      async (tx) => {
        const filters = await normalizeShipmentSearchText(tx, q.filters);
        const base = Prisma.sql`
        s.sync_hidden_at IS NULL
        AND s.owner_user_id = ${owner}::uuid
        ${shipmentCustomerFilter(q.customerId)}
        ${shipmentSearch(q, owner)}
        ${shipmentLinkFilter(q.hasCustomer)}
        ${shipmentAdvancedFilters(filters)}
      `;
        const where = q.stage
          ? Prisma.sql`
            ${base}
            AND s.logistics_stage = ${q.stage}
          `
          : base;
        const shipments = await tx.$queryRaw<RootSummary[]>(
          Prisma.sql`
          SELECT ${summary}
          FROM shipments s
          ${customerJoin}
          ${attributes}
          WHERE ${where}
          ORDER BY
            s.created_at DESC,
            s.id DESC
          LIMIT ${q.pageSize}
          OFFSET ${(q.page - 1) * q.pageSize}
        `,
        );
        const counts = await tx.$queryRaw<
          { stage: LogisticsStageCode; count: number }[]
        >(
          Prisma.sql`
          SELECT
            s.logistics_stage AS stage,
            count(*)::int AS count
          FROM shipments s
          ${attributes}
          WHERE ${base}
          GROUP BY s.logistics_stage
        `,
        );
        let serviceRows: (ShipmentServiceView & { shipmentId: string })[] = [];
        let chargeRows: ChargeGroup[] = [],
          milestoneRows: MilestoneGroup[] = [];
        let itemRows: {
          shipmentId: string;
          firstName: string;
          lineCount: number;
        }[] = [];
        if (shipments.length) {
          const ids = shipments.map((row) => row.id);
          serviceRows = await tx.$queryRaw<typeof serviceRows>`
          SELECT
            shipment_id AS "shipmentId",
            service_code AS "serviceCode",
            enabled
          FROM shipment_services
          WHERE shipment_id = ANY(${ids}::uuid[])
        `;
          chargeRows = await tx.$queryRaw<ChargeGroup[]>`
          SELECT
            shipment_id AS "shipmentId",
            charge_code AS "chargeCode",
            count(*)::int AS count,
            CASE WHEN count(*) = 1 THEN max(amount)::text ELSE NULL END AS amount,
            CASE WHEN count(*) = 1 THEN min(currency::text) ELSE NULL END AS currency
          FROM shipment_charges
          WHERE shipment_id = ANY(${ids}::uuid[])
          GROUP BY
            shipment_id,
            charge_code
        `;
          milestoneRows = await tx.$queryRaw<MilestoneGroup[]>`
          SELECT
            shipment_id AS "shipmentId",
            milestone_code AS "milestoneCode",
            occurred_at AS "occurredAt",
            location_name AS "locationName"
          FROM shipment_milestones
          WHERE shipment_id = ANY(${ids}::uuid[])
        `;
          itemRows = await tx.$queryRaw<typeof itemRows>`
          WITH grouped AS (
            SELECT
              shipment_id,
              min(line_no) AS first_line,
              count(*)::int AS "lineCount"
            FROM shipment_items
            WHERE shipment_id = ANY(${ids}::uuid[])
            GROUP BY shipment_id
          )
          SELECT
            g.shipment_id AS "shipmentId",
            i.name AS "firstName",
            g."lineCount"
          FROM grouped g
          JOIN shipment_items i
            ON i.shipment_id = g.shipment_id
            AND i.line_no = g.first_line
        `;
        }
        const servicesById = groupByShipment(serviceRows);
        const chargesById = groupByShipment(chargeRows),
          milestonesById = groupByShipment(milestoneRows);
        const itemsById = new Map(
          itemRows.map((row) => [
            row.shipmentId,
            { firstName: row.firstName, lineCount: row.lineCount },
          ]),
        );
        const projected = shipments.map((row) => ({
          ...rootProjection(row),
          serviceSummary: serviceSummary(servicesById.get(row.id) ?? []),
          chargeSummary: chargeSummary(chargesById.get(row.id) ?? []),
          milestoneSummary: milestoneSummary(milestonesById.get(row.id) ?? []),
          itemSummary: itemsById.get(row.id) ?? {
            firstName: null,
            lineCount: 0,
          },
        }));
        const byStage = Object.fromEntries(
          Object.values(LogisticsStage).map((s) => [s, 0]),
        ) as Record<LogisticsStageCode, number>;
        let total = 0;
        for (const row of counts) {
          byStage[row.stage] = row.count;
          total += row.count;
        }
        const filteredTotal = q.stage ? byStage[q.stage] : total;
        return {
          shipments: projected,
          pagination: pagination(q, filteredTotal),
          stats: { total, byStage, claims: null },
          claimFilterAvailable: false as const,
        };
      },
      true,
    );
  }
  async get(owner: string, id: string) {
    return this.transaction(owner, async (tx) => {
      const rows = await tx.$queryRaw<
        (Omit<
          ShipmentDetail,
          | "freightUnitPrice"
          | "providerCreatedAt"
          | "originWarehouseProviderId"
          | "lastMileMethod"
          | "services"
          | "serviceSummary"
          | "charges"
          | "milestones"
          | "items"
          | "chargeSummary"
          | "milestoneSummary"
          | "itemSummary"
        > & { providerAttributes: unknown })[]
      >(
        Prisma.sql`
          SELECT ${detail}
          FROM shipments s
          ${customerJoin}
          WHERE s.sync_hidden_at IS NULL
            AND s.id = ${id}::uuid
            AND s.owner_user_id = ${owner}::uuid
        `,
      );
      if (!rows.length) throw new ShipmentError("NOT_FOUND");
      const services = await tx.$queryRaw<ShipmentServiceView[]>`
        SELECT
          id,
          service_code AS "serviceCode",
          enabled
        FROM shipment_services
        WHERE shipment_id = ${id}::uuid
      `;
      const serviceOrder = Object.values(S);
      services.sort(
        (a, b) =>
          serviceOrder.indexOf(a.serviceCode) -
          serviceOrder.indexOf(b.serviceCode),
      );
      const charges = await tx.$queryRaw<
        (ShipmentChargeView & { count: number })[]
      >`
        SELECT
          id,
          line_no AS "lineNo",
          charge_code AS "chargeCode",
          amount::text,
          currency,
          provider_label AS "providerLabel",
          count(*) OVER (PARTITION BY charge_code)::int AS count
        FROM shipment_charges
        WHERE shipment_id = ${id}::uuid
        ORDER BY line_no
      `;
      const milestones = await tx.$queryRaw<ShipmentMilestoneView[]>`
        SELECT
          id,
          milestone_code AS "milestoneCode",
          occurred_at AS "occurredAt",
          location_name AS "locationName",
          provider_label AS "providerLabel"
        FROM shipment_milestones
        WHERE shipment_id = ${id}::uuid
      `;
      const order = Object.values(M);
      milestones.sort(
        (a, b) =>
          order.indexOf(a.milestoneCode) - order.indexOf(b.milestoneCode),
      );
      const items = await tx.$queryRaw<ShipmentItemView[]>`
        SELECT
          id,
          line_no AS "lineNo",
          name,
          quantity,
          unit_value::text AS "unitValue",
          currency
        FROM shipment_items
        WHERE shipment_id = ${id}::uuid
        ORDER BY line_no
      `;
      const selectedAttributes = attributes(rows[0]);
      return {
        ...rootProjection(rows[0], selectedAttributes),
        originWarehouseProviderId: selectedAttributes.originWarehouseId ?? null,
        providerCreatedAt: selectedAttributes.providerCreatedAt
          ? new Date(selectedAttributes.providerCreatedAt!)
          : null,
        lastMileMethod: selectedAttributes.lastMileMethod ?? null,
        services,
        serviceSummary: serviceSummary(services),
        charges: charges.map(
          ({ id, lineNo, chargeCode, amount, currency, providerLabel }) => ({
            id,
            lineNo,
            chargeCode,
            amount,
            currency,
            providerLabel,
          }),
        ),
        milestones,
        items,
        chargeSummary: chargeSummary(charges),
        milestoneSummary: milestoneSummary(milestones),
        itemSummary: {
          firstName: items[0]?.name ?? null,
          lineCount: items.length,
        },
      };
    });
  }
  async history(owner: string, id: string, q: ShipmentPageQuery) {
    return this.transaction(owner, async (tx) => {
      const root = await tx.$queryRaw<{ id: string }[]>`
        SELECT id
        FROM shipments
        WHERE sync_hidden_at IS NULL
          AND id = ${id}::uuid
          AND owner_user_id = ${owner}::uuid
      `;
      if (!root.length) throw new ShipmentError("NOT_FOUND");
      const history = await tx.$queryRaw<ShipmentHistoryView[]>`
        SELECT
          id,
          source_version AS "sourceVersion",
          processor_version AS "processorVersion",
          from_stage AS "fromStage",
          to_stage AS "toStage",
          provider_status AS "providerStatus",
          provider_changed_at AS "providerChangedAt",
          observed_at AS "observedAt"
        FROM shipment_stage_history
        WHERE shipment_id = ${id}::uuid
        ORDER BY
          observed_at DESC,
          id DESC
        LIMIT ${q.pageSize}
        OFFSET ${(q.page - 1) * q.pageSize}
      `;
      const count = await tx.$queryRaw<{ total: number }[]>`
        SELECT count(*)::int AS total
        FROM shipment_stage_history
        WHERE shipment_id = ${id}::uuid
      `;
      return { history, pagination: pagination(q, count[0].total) };
    });
  }
}
