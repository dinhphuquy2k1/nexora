import { isUuid } from "../../common/validation/uuid";
import { API_JSON_BODY_LIMIT_BYTES } from "../../common/http/json-body-limit";
import {
  parsePagination,
  parsePositiveInteger,
} from "@nexora/shared/validation";
import { shipmentSearchInput } from "../../shipment/application/shipment-search-input";
import { ShipmentError, shipmentRecord } from "../../shipment/domain/shipment";
import type { ShipmentSearchCondition } from "../../shipment/application/shipment-search-input";
import {
  FILTER_FEATURE,
  FILTER_REVISION_MAX,
  invalidPreference,
  isPreferenceText,
  preferenceName,
  preferenceRevision,
} from "../domain/filter-preference";

function record(
  input: unknown,
  keys: readonly string[],
): Record<string, unknown> {
  if (
    !input ||
    typeof input !== "object" ||
    Array.isArray(input) ||
    Object.keys(input).some((key) => !keys.includes(key))
  )
    invalidPreference();
  return input as Record<string, unknown>;
}

export function filterPreferenceConfiguration(input: unknown): {
  wire: string;
  filters: readonly ShipmentSearchCondition[];
} {
  try {
    const config = shipmentRecord(input, ["filters", "quickFilter", "q"]);
    const query = shipmentSearchInput(config);
    const wire = JSON.stringify(config, (_key, value: unknown) => {
      if (typeof value === "string" && !isPreferenceText(value))
        invalidPreference();
      return value;
    });
    if (Buffer.byteLength(wire, "utf8") > API_JSON_BODY_LIMIT_BYTES)
      invalidPreference();
    return { wire, filters: query.filters };
  } catch (error) {
    if (error instanceof ShipmentError && error.code === "VALIDATION_ERROR")
      invalidPreference();
    throw error;
  }
}

export function createFilterPreferenceInput(input: unknown) {
  const raw = record(input, ["feature", "name", "configuration"]);
  if (raw.feature !== FILTER_FEATURE) invalidPreference();
  return {
    name: preferenceName(raw.name),
    configuration: filterPreferenceConfiguration(raw.configuration),
  };
}

export function replaceFilterPreferenceInput(input: unknown) {
  const raw = record(input, ["expectedRevision", "name", "configuration"]);
  return {
    name: preferenceName(raw.name),
    revision: preferenceRevision(raw.expectedRevision),
    configuration: filterPreferenceConfiguration(raw.configuration),
  };
}

export function filterPreferencePage(input: unknown) {
  const raw = record(input, ["feature", "page", "pageSize"]);
  if (raw.feature !== FILTER_FEATURE) invalidPreference();
  const page = parsePagination(raw.page, raw.pageSize);
  if (!page) invalidPreference();
  return page;
}

export function deleteFilterPreferenceInput(input: unknown): number {
  const raw = record(input, ["expectedRevision"]);
  if (typeof raw.expectedRevision !== "string") invalidPreference();
  const revision = parsePositiveInteger(
    raw.expectedRevision,
    0,
    FILTER_REVISION_MAX,
  );
  if (revision === null) invalidPreference();
  return revision;
}

export function filterPreferenceId(id: unknown): string {
  if (!isUuid(id)) invalidPreference();
  return id.toLowerCase();
}
