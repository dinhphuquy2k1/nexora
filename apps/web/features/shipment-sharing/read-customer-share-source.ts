import { isUuid } from "@nexora/shared/validation";
import { customerApi } from "../customers/api.ts";
import { CustomerApiError } from "../customers/errors.ts";
import { shipmentApi, type ShipmentApi } from "../retail-packages/api.ts";
import { ShipmentApiError } from "../retail-packages/errors.ts";
import { toRetailRow } from "../retail-packages/row.ts";
import {
  hasValidAssignmentProjection,
  sameAssignmentUuid,
} from "../retail-packages/shipment-assignment-policy.ts";
import type { ShipmentSummary } from "../retail-packages/types.ts";
import type { LoadSharePreview } from "./SharePreview.tsx";
import {
  isSharePreviewPage,
  type ShareCustomer,
  type ShareShipment,
  type ShareSource,
} from "./share-draft.ts";

const concurrentShareReads = 4;

export function shareReadStatus(error: unknown) {
  return error instanceof ShipmentApiError || error instanceof CustomerApiError
    ? error.status
    : undefined;
}

export function isShareAccessDenied(error: unknown) {
  const status = shareReadStatus(error);
  return status === 401 || status === 403;
}

export function checkedShareIds(ids: readonly string[]) {
  if (!ids.every(isUuid)) throw Error("INVALID_SHARE_SELECTION");
  return [...new Set(ids.map((id) => id.toLowerCase()))];
}

export async function readInShareBatches<T>(
  ids: readonly string[],
  signal: AbortSignal,
  read: (id: string, signal: AbortSignal) => Promise<T>,
) {
  const cancellation = new AbortController();
  const requestSignal = AbortSignal.any([signal, cancellation.signal]);
  const values = new Map<string, T>();
  const missingIds: string[] = [];
  let readFailed = false;
  let cursor = 0;

  async function next() {
    while (!requestSignal.aborted && cursor < ids.length) {
      const id = ids[cursor++];
      try {
        const result = await read(id, requestSignal);
        requestSignal.throwIfAborted();
        values.set(id, result);
      } catch (error) {
        if (requestSignal.aborted) return;
        if (isShareAccessDenied(error)) {
          cancellation.abort();
          throw error;
        }
        if (shareReadStatus(error) === 404) missingIds.push(id);
        else readFailed = true;
      }
    }
  }

  await Promise.all(
    Array.from({ length: Math.min(concurrentShareReads, ids.length) }, next),
  );
  signal.throwIfAborted();
  return { values, missingIds, readFailed };
}

export function projectShareShipment(shipment: ShipmentSummary): ShareShipment {
  if (!hasValidAssignmentProjection(shipment))
    throw Error("MALFORMED_RESPONSE");
  const row = toRetailRow(shipment);
  return {
    id: row.id.toLowerCase(),
    customerId: row.customerId?.toLowerCase() ?? null,
    trackingCode: row.trackingCode,
    productName: row.productName,
    carrierLabel: row.carrierLabel,
    status: row.statusText,
    stage: row.status,
    packageCount: row.packageCount,
    weightKg: row.weightKg,
  };
}

export function createCustomerShareReads(
  shipments: Pick<ShipmentApi, "list"> = shipmentApi,
  customers: Pick<typeof customerApi, "get"> = customerApi,
) {
  const loadPreview: LoadSharePreview = async (
    { customerId, query, page, pageSize },
    signal,
  ) => {
    const list = await shipments.list(
      { customerId, shipmentQ: query.trim() || undefined, page, pageSize },
      signal,
    );
    const result = {
      total: list.pagination.total,
      rows: list.shipments.map(projectShareShipment),
    };
    if (
      list.pagination.page !== page ||
      list.pagination.pageSize !== pageSize ||
      !isSharePreviewPage(result, customerId, page, pageSize)
    )
      throw Error("MALFORMED_RESPONSE");
    return result;
  };

  async function readSource(
    selectedIds: readonly string[],
    signal: AbortSignal,
    fallbacks: ReadonlyMap<string, ShareCustomer> = new Map(),
  ): Promise<ShareSource> {
    const ids = checkedShareIds(selectedIds);
    let incomplete = false;
    const result = await readInShareBatches(
      ids,
      signal,
      async (id, request) => {
        let identity = fallbacks.get(id);
        try {
          const customer = await customers.get(id, request);
          if (!sameAssignmentUuid(customer.id, id))
            throw Error("MALFORMED_RESPONSE");
          identity = {
            id,
            code: customer.code,
            name: customer.name,
            phone: customer.phone,
            eligibleCount: null,
            searchText: "",
          };
        } catch (error) {
          if (
            !identity ||
            isShareAccessDenied(error) ||
            shareReadStatus(error) === 404
          )
            throw error;
          incomplete = true;
        }

        try {
          const { total } = await loadPreview(
            { customerId: id, query: "", page: 1, pageSize: 1 },
            request,
          );
          return { ...identity, eligibleCount: total };
        } catch (error) {
          if (isShareAccessDenied(error)) throw error;
          incomplete = true;
          return identity;
        }
      },
    );
    return {
      ownerId: null,
      selected: [],
      groups: ids.flatMap((id) => {
        const customer = result.values.get(id);
        return customer ? [customer] : [];
      }),
      links: null,
      missingIds: result.missingIds,
      readFailed: incomplete || result.readFailed,
    };
  }

  async function searchGroups(
    ids: readonly string[],
    query: string,
    signal: AbortSignal,
  ) {
    const result = await readInShareBatches(
      checkedShareIds(ids),
      signal,
      async (customerId, request) => {
        const page = await loadPreview(
          { customerId, query, page: 1, pageSize: 1 },
          request,
        );
        return page.total > 0;
      },
    );
    if (result.readFailed) throw Error("SHARE_SEARCH_FAILED");
    return new Set(
      [...result.values].flatMap(([id, matches]) => (matches ? [id] : [])),
    );
  }

  return { loadPreview, readSource, searchGroups };
}

export const customerShareReads = createCustomerShareReads();
export type SearchShareGroups = typeof customerShareReads.searchGroups;
