import type { components } from "@nexora/sdk";
import { createWorkspaceApiClient } from "../../lib/api/workspace-client.ts";
import { ShipmentApiError } from "./errors.ts";
import { shipmentJsonFits, type SavedConfiguration } from "./filters.ts";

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
function checkBody(body: object) {
  if (!shipmentJsonFits(body)) throw new ShipmentApiError(413, null);
}

export function createSavedFilterApi(client = createWorkspaceApiClient()) {
  return {
    list: async (page: number, signal?: AbortSignal) =>
      responseData(
        await client.GET("/api/filter-preferences", {
          params: { query: { feature: "retail", page, pageSize: 10 } },
          signal,
        }),
      ),
    get: async (id: string, signal?: AbortSignal) =>
      responseData(
        await client.GET("/api/filter-preferences/{id}", {
          params: { path: { id } },
          signal,
        }),
      ).preference,
    create: async (name: string, configuration: SavedConfiguration) => {
      const body: components["schemas"]["CreateFilterPreferenceDto"] = {
        name,
        configuration,
        feature: "retail",
      };
      checkBody(body);
      return responseData(
        await client.POST("/api/filter-preferences", { body }),
      ).preference;
    },
    replace: async (
      record: SavedFilter,
      name: string,
      configuration: SavedConfiguration,
    ) => {
      const body = { name, configuration, expectedRevision: record.revision };
      checkBody(body);
      return responseData(
        await client.PUT("/api/filter-preferences/{id}", {
          params: { path: { id: record.id } },
          body,
        }),
      ).preference;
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
