import { ShipmentSearchOperator as Op } from "@nexora/shared/shipment";
import {
  displayDate,
  getOperators,
  isDateField,
  isPresence,
  isSet,
  type FilterCondition,
  type FilterField,
  type FilterOperator,
} from "./filter-values.ts";

function defaultOperator(field: FilterField): FilterOperator {
  if (isDateField(field)) return Op.PRESET;
  if (field === "weightKg") return Op.GTE;
  if (field === "freightUnitPrice") return Op.BETWEEN;
  return getOperators(field)[0];
}
function draftValue(
  condition: FilterCondition | undefined,
  field: FilterField,
  operator: FilterOperator,
) {
  const raw = condition && "value" in condition ? condition.value : undefined;
  let first = isDateField(field) && operator === Op.PRESET ? "last7Days" : "";
  if (field === "hasCustomer") first = "false";
  let last = "";
  let selected: string[] = [];
  let currency = "VND";
  if (typeof raw === "string")
    first =
      isDateField(field) && operator !== Op.PRESET ? displayDate(raw) : raw;
  else if (typeof raw === "boolean") first = String(raw);
  else if (Array.isArray(raw)) {
    if (field === "trackingCode") first = raw.join("\n");
    else if (field === "customerId")
      selected = [...new Set(raw.map((id) => id.toLowerCase()))];
    else if (isSet(operator)) selected = raw;
    else {
      first = isDateField(field) ? displayDate(raw[0] ?? "") : (raw[0] ?? "");
      last = isDateField(field) ? displayDate(raw[1] ?? "") : (raw[1] ?? "");
    }
  } else if (raw) {
    currency = raw.currency;
    first = "amount" in raw ? raw.amount : raw.min;
    last = "max" in raw ? raw.max : "";
  }
  return { first, last, selected, currency };
}

type EditorDraft = {
  field: FilterField;
  operator: FilterOperator;
  draft: ReturnType<typeof draftValue>;
};

export function createEditorDraft(
  source: FilterField | FilterCondition = "trackingCode",
): EditorDraft {
  const field = typeof source === "string" ? source : source.field;
  const condition = typeof source === "string" ? undefined : source;
  const operator = condition?.operator ?? defaultOperator(field);
  return { field, operator, draft: draftValue(condition, field, operator) };
}

export function changeDraftOperator(
  { field, operator: previous, draft }: EditorDraft,
  operator: FilterOperator,
): EditorDraft {
  if (
    isPresence(operator) ||
    isPresence(previous) ||
    (isDateField(field) && (previous === Op.PRESET || operator === Op.PRESET))
  )
    return { field, operator, draft: draftValue(undefined, field, operator) };
  if (field === "trackingCode" && isSet(previous) && !isSet(operator))
    return { field, operator, draft: { ...draft, first: "" } };
  // A range may be restored during this edit. Validation selects the wire operands.
  return { field, operator, draft };
}
