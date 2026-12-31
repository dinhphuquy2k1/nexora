import { ShipmentSearchOperator as Op } from "@nexora/shared/shipment";
import type { Summary } from "../customers/types.ts";
import {
  filterFields,
  filterSummary,
  filterSetKeys,
  type FilterCondition,
} from "./filters.ts";
import { stageLabel } from "./presentation.ts";

export type CustomerLabel = Pick<Summary, "id" | "name" | "code" | "status">;
export type CustomerLabels = ReadonlyMap<string, CustomerLabel>;

// Page data may include contact information. Only copy selected display fields.
export function customerLabels(
  ids: readonly string[],
  known: CustomerLabels,
  rows: readonly CustomerLabel[] = [],
): CustomerLabels {
  const next = new Map<string, CustomerLabel>();
  for (const key of ids) {
    const id = key.toLowerCase();
    const item = known.get(id);
    if (item) next.set(id, item);
  }
  const selected = new Set(ids.map((id) => id.toLowerCase()));
  for (const { id: raw, name, code, status } of rows) {
    const id = raw.toLowerCase();
    if (selected.has(id)) next.set(id, { id, name, code, status });
  }
  return next;
}
export function retainedLabels(
  filters: readonly FilterCondition[],
  known: CustomerLabels,
): CustomerLabels {
  const ids = filters.flatMap((c) => (c.field === "customerId" ? c.value : []));
  return customerLabels(ids, known);
}

export function customerName(id: string, labels: CustomerLabels) {
  const person = labels.get(id.toLowerCase());
  return person
    ? person.name + " (" + person.code + ")"
    : "Khách hàng chưa có thông tin · " + id.slice(-8);
}

export function chipLabel(condition: FilterCondition, labels: CustomerLabels) {
  if (condition.operator !== Op.IN && condition.operator !== Op.NOT_IN)
    return filterSummary(condition);
  const { field, operator, value } = condition;
  const count = filterSetKeys(field, value).size;
  const prefix =
    filterFields[field].label + " · " + (operator === Op.NOT_IN ? "Trừ " : "");
  if (field === "customerId") {
    if (count === 1) return prefix + customerName(value[0]!, labels);
    return prefix + count + " khách hàng";
  }
  if (field === "logisticsStage") {
    if (count === 1 && value[0] !== undefined)
      return prefix + stageLabel(value[0]);
    return prefix + count + " trạng thái";
  }
  return prefix + count + " mã";
}
