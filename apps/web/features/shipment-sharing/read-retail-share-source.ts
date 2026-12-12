import { isUuid } from "@nexora/shared/validation";
import type { ShipmentApi } from "../retail-packages/api.ts";
import { ShipmentApiError } from "../retail-packages/errors.ts";
import { toRetailRow } from "../retail-packages/row.ts";
import {
  hasValidAssignmentProjection,
  sameAssignmentUuid,
} from "../retail-packages/shipment-assignment-policy.ts";
import type {
  ShareCustomer,
  ShareShipment,
  ShareSource,
} from "./share-draft.ts";

const parallelDetails = 4;

export async function readRetailShareSource(
  selectedIds: readonly string[],
  api: Pick<ShipmentApi, "get">,
  signal: AbortSignal,
): Promise<ShareSource> {
  const ids = [...new Set(selectedIds.map((id) => id.toLowerCase()))];
  if (ids.some((id) => !isUuid(id))) throw Error("INVALID_SHARE_SELECTION");
  const cancellation = new AbortController();
  const requestSignal = AbortSignal.any([signal, cancellation.signal]);
  const rows = new Map<string, ShareShipment>();
  const customers = new Map<string, ShareCustomer>();
  const missingIds: string[] = [];
  let readFailed = false;
  let cursor = 0;

  async function readNext() {
    while (!requestSignal.aborted && cursor < ids.length) {
      const id = ids[cursor++];
      try {
        const detail = await api.get(id, requestSignal);
        requestSignal.throwIfAborted();
        if (
          !sameAssignmentUuid(detail.id, id) ||
          !hasValidAssignmentProjection(detail)
        )
          throw Error("MALFORMED_RESPONSE");
        const row = toRetailRow(detail);
        const customerId = row.customerId?.toLowerCase() ?? null;
        if (customerId && row.customer) {
          customers.set(customerId, {
            id: customerId,
            name: row.customer.name,
            code: row.customer.code,
            phone: "",
            eligibleCount: null,
            searchText: "",
          });
        }
        rows.set(id, {
          id,
          customerId,
          trackingCode: row.trackingCode,
          productName: row.productName,
          carrierLabel: row.carrierLabel,
          status: row.statusText,
          stage: row.status,
          packageCount: row.packageCount,
          weightKg: row.weightKg,
        });
      } catch (error) {
        if (requestSignal.aborted) return;
        if (error instanceof ShipmentApiError) {
          if (error.status === 401 || error.status === 403) {
            cancellation.abort();
            throw error;
          }
          if (error.status === 404) {
            missingIds.push(id);
            continue;
          }
        }
        readFailed = true;
      }
    }
  }

  await Promise.all(
    Array.from({ length: Math.min(parallelDetails, ids.length) }, readNext),
  );
  signal.throwIfAborted();
  return {
    ownerId: null,
    selected: ids.flatMap((id) => {
      const row = rows.get(id);
      return row ? [row] : [];
    }),
    groups: [...customers.values()],
    links: null,
    missingIds,
    readFailed,
  };
}
