import { isUuid } from "@nexora/shared/validation";
import type { components } from "@nexora/sdk";
import { createWorkspaceApiClient } from "../../lib/api/workspace-client.ts";
import { ShipmentApiError } from "./errors.ts";
import {
  ShipmentSearchOperator as Op,
  ShipmentSearchQuickFilters,
  ShipmentWeightUnit,
} from "@nexora/shared/shipment";
import {
  createCondition,
  filterFields,
  getOperators,
  isPresence,
  isPreset,
  isStage,
  isSet,
  shipmentJsonFits,
  type FilterCondition,
  type SavedConfiguration,
} from "./filters.ts";

export type SavedFilter = components["schemas"]["FilterPreferenceDto"];
function responseData<T>({
  response,
  data,
  error,
}: {
  response: Response;
  data?: T;
  error?: unknown;
}): T {
  if (!response.ok)
    throw new ShipmentApiError(
      response.status,
      error,
      response.headers.get("x-request-id"),
    );
  if (!data) throw Error("MALFORMED_PREFERENCE_RESPONSE");
  return data;
}
// Check the shapes consumed by the editor and canonical identity functions.
// Keep the server's wire values intact, especially literal tracking sets.
function readableCondition(condition: FilterCondition): boolean {
  if (!condition || typeof condition !== "object") return false;
  const { field, operator } = condition;
  if (
    typeof field !== "string" ||
    !Object.hasOwn(filterFields, field) ||
    !getOperators(field).includes(operator)
  )
    return false;
  if (isPresence(operator)) return !("value" in condition);
  if (!("value" in condition)) return false;
  const { value } = condition;
  if (field === "hasCustomer") return typeof value === "boolean";
  if (isSet(operator))
    return (
      Array.isArray(value) &&
      value.length > 0 &&
      value.every((part) => {
        if (typeof part !== "string") return false;
        if (field === "logisticsStage") return isStage(part);
        if (field === "customerId") return isUuid(part);
        return true;
      })
    );
  if (operator === Op.PRESET)
    return typeof value === "string" && isPreset(value);
  if (field === "freightUnitPrice") {
    if (
      !value ||
      typeof value !== "object" ||
      Array.isArray(value) ||
      value.unit !== ShipmentWeightUnit.KILOGRAM ||
      typeof value.currency !== "string"
    )
      return false;
    if (operator === Op.BETWEEN) {
      return (
        "min" in value &&
        typeof value.min === "string" &&
        typeof value.max === "string" &&
        !!createCondition(
          field,
          operator,
          value.min,
          value.max,
          [],
          value.currency,
        )
      );
    }
    return (
      "amount" in value &&
      typeof value.amount === "string" &&
      !!createCondition(field, operator, value.amount, "", [], value.currency)
    );
  }
  if (operator === Op.BETWEEN) {
    if (
      !Array.isArray(value) ||
      value.length !== 2 ||
      !value.every((part) => typeof part === "string")
    )
      return false;
    return (
      field !== "weightKg" ||
      !!createCondition(field, operator, value[0]!, value[1]!)
    );
  }
  return (
    typeof value === "string" &&
    (field !== "weightKg" || !!createCondition(field, operator, value))
  );
}

function checkedRecord(record: SavedFilter, expectedId?: string) {
  if (
    !isUuid(record?.id) ||
    (expectedId !== undefined && record.id !== expectedId) ||
    record.feature !== "retail" ||
    record.schemaVersion !== 1 ||
    !Number.isSafeInteger(record.revision) ||
    record.revision < 1 ||
    typeof record.name !== "string" ||
    !record.name.trim() ||
    !record.configuration ||
    typeof record.configuration !== "object" ||
    Array.isArray(record.configuration) ||
    (record.configuration.q !== undefined &&
      typeof record.configuration.q !== "string") ||
    (record.configuration.quickFilter !== undefined &&
      !ShipmentSearchQuickFilters.includes(record.configuration.quickFilter)) ||
    (record.configuration.filters !== undefined &&
      (!Array.isArray(record.configuration.filters) ||
        !record.configuration.filters.every(readableCondition)))
  )
    throw Error("MALFORMED_PREFERENCE_RESPONSE");
  return record;
}
function checkBody(body: object) {
  if (!shipmentJsonFits(body)) throw new ShipmentApiError(413, null);
}

export function createSavedFilterApi(client = createWorkspaceApiClient()) {
  return {
    list: async (page: number, signal?: AbortSignal) => {
      const result = responseData(
        await client.GET("/api/filter-preferences", {
          params: { query: { feature: "retail", page, pageSize: 10 } },
          signal,
        }),
      );
      if (
        !Array.isArray(result.preferences) ||
        result.pagination?.page !== page ||
        !Number.isSafeInteger(result.pagination.totalPages) ||
        !Number.isSafeInteger(result.pagination.total)
      )
        throw Error("MALFORMED_PREFERENCE_RESPONSE");
      for (const row of result.preferences) checkedRecord(row);
      return result;
    },
    get: async (id: string, signal?: AbortSignal) =>
      checkedRecord(
        responseData(
          await client.GET("/api/filter-preferences/{id}", {
            params: { path: { id } },
            signal,
          }),
        ).preference,
        id,
      ),
    create: async (name: string, configuration: SavedConfiguration) => {
      const body: components["schemas"]["CreateFilterPreferenceDto"] = {
        name,
        configuration,
        feature: "retail",
      };
      checkBody(body);
      return checkedRecord(
        responseData(await client.POST("/api/filter-preferences", { body }))
          .preference,
      );
    },
    replace: async (
      record: SavedFilter,
      name: string,
      configuration: SavedConfiguration,
    ) => {
      const body = { name, configuration, expectedRevision: record.revision };
      checkBody(body);
      return checkedRecord(
        responseData(
          await client.PUT("/api/filter-preferences/{id}", {
            params: { path: { id: record.id } },
            body,
          }),
        ).preference,
        record.id,
      );
    },
    remove: async (record: SavedFilter) => {
      const { response, error } = await client.DELETE(
        "/api/filter-preferences/{id}",
        {
          params: {
            path: { id: record.id },
            query: { expectedRevision: record.revision },
          },
        },
      );
      if (!response.ok)
        throw new ShipmentApiError(
          response.status,
          error,
          response.headers.get("x-request-id"),
        );
      if (response.status !== 204) throw Error("MALFORMED_PREFERENCE_RESPONSE");
    },
  };
}
export const savedFilterApi = createSavedFilterApi();
export function savedFilterError(error: unknown) {
  if (error instanceof ShipmentApiError) {
    switch (error.status) {
      case 400:
        return "Tên hoặc điều kiện bộ lọc không hợp lệ. Hãy kiểm tra lại.";
      case 401:
        return "Phiên đăng nhập đã hết hạn.";
      case 403:
        return "Bạn không có quyền thực hiện yêu cầu này.";
      case 404:
        return "Bộ lọc đã lưu không còn khả dụng.";
      case 409:
        return "Bộ lọc đã thay đổi ở nơi khác. Hãy kiểm tra phiên bản mới nhất.";
      case 413:
        return "Bộ lọc vượt giới hạn dung lượng của yêu cầu.";
      case 429:
        return "Có quá nhiều yêu cầu. Vui lòng thử lại sau.";
    }
  }
  return "Không thể hoàn tất yêu cầu bộ lọc đã lưu.";
}
