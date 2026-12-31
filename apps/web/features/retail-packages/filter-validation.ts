import { ShipmentSearchOperator as Op } from "@nexora/shared/shipment";
import {
  filterIdentity,
  filterLimitsError,
  shipmentJsonFits,
  type FilterCondition,
  type FilterIssue,
} from "./filters.ts";
import { applyFilter } from "./query.ts";
import { shipmentListQuery } from "./presentation.ts";
import type { RetailQuery } from "./types.ts";

type Edit = { index?: number; condition?: FilterCondition };
type Preview =
  | { ok: true; query: RetailQuery; confirm: boolean }
  | { ok: false; issue: FilterIssue };
function currentTarget(current: RetailQuery, { index, condition }: Edit) {
  if (index === undefined) return true;
  if (index === -1)
    return (
      condition?.field === "hasCustomer" &&
      current.quickFilter === (condition.value ? "linked" : "unlinked")
    );
  const original = current.filters[index];
  return (
    original &&
    condition &&
    filterIdentity(original) === filterIdentity(condition)
  );
}

// Evaluate the exact candidate again from the live query on submit.
export function previewFilter(
  current: RetailQuery,
  condition: FilterCondition,
  intent: Edit,
): Preview {
  if (!currentTarget(current, intent))
    return { ok: false, issue: { code: "stale", target: "form" } };
  const linkage = intent.index === -1;
  const previous = linkage ? { ...current, quickFilter: undefined } : current;
  if (
    condition.field === "customerId" &&
    condition.operator === Op.NOT_IN &&
    previous.quickFilter === "unlinked"
  )
    return { ok: false, issue: { code: "linkage", target: "form" } };
  const confirm =
    condition.field === "hasCustomer" &&
    !condition.value &&
    current.filters.some((c) => c.field === "customerId");
  const query = applyFilter(
    previous,
    condition,
    linkage ? undefined : intent.index,
    confirm,
  );
  const issue = filterLimitsError(query.filters);
  if (issue) return { ok: false, issue };
  const request = shipmentListQuery(query);
  if (request && !shipmentJsonFits(request))
    return { ok: false, issue: { code: "budget", target: "form" } };
  return { ok: true, query, confirm };
}
