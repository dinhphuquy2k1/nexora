import type { ShipmentApi } from "../retail-packages/api.ts";
import { sameAssignmentUuid } from "../retail-packages/shipment-assignment-policy.ts";
import {
  checkedShareIds,
  projectShareShipment,
  readInShareBatches,
  type createCustomerShareReads,
} from "./read-customer-share-source.ts";
import { createShareReadQueue } from "./share-read-queue.ts";
import type { ShareCustomer, ShareSource } from "./share-draft.ts";

export async function readRetailShareSource(
  selectedIds: readonly string[],
  api: Pick<ShipmentApi, "get">,
  signal: AbortSignal,
  readCustomers?: ReturnType<typeof createCustomerShareReads>["readSource"],
  schedule = createShareReadQueue(),
): Promise<ShareSource> {
  const ids = checkedShareIds(selectedIds);
  const customers = new Map<string, ShareCustomer>();
  const result = await readInShareBatches(ids, signal, async (id, request) => {
    const detail = await schedule(request, () => api.get(id, request));
    if (!sameAssignmentUuid(detail.id, id)) throw Error("MALFORMED_RESPONSE");
    const row = projectShareShipment(
      detail,
      detail.items.map(({ name }) => name),
    );
    if (row.customerId && detail.customer) {
      customers.set(row.customerId, {
        id: row.customerId,
        name: detail.customer.name,
        code: detail.customer.code,
        phone: "",
        eligibleCount: null,
      });
    }
    return row;
  });
  const authoritative = await readCustomers?.(
    [...customers.keys()],
    signal,
    customers,
  );
  const missingCustomers = new Set(authoritative?.missingIds);
  return {
    ownerId: null,
    selected: ids.flatMap((id) => {
      const row = result.values.get(id);
      return row ? [row] : [];
    }),
    groups: authoritative?.groups ?? [...customers.values()],
    links: null,
    missingIds: [
      ...result.missingIds,
      ...ids.filter((id) =>
        missingCustomers.has(result.values.get(id)?.customerId ?? ""),
      ),
    ],
    readFailed: result.readFailed || Boolean(authoritative?.readFailed),
  };
}
