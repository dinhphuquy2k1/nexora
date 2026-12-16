import { createWorkspaceApiClient } from "../../lib/api/workspace-client.ts";
import { shipmentJsonFits } from "./filters.ts";
import { ShipmentApiError } from "./errors.ts";
import {
  readShipmentPage,
  readShipment,
  readShipmentHistory,
  readShipmentCustomerAssignment,
} from "./response.ts";
import type { ShipmentListQuery, ShipmentCustomerAssignment } from "./types.ts";
export function createShipmentApi(client = createWorkspaceApiClient()) {
  const result = (r: {
    response: Response;
    data?: unknown;
    error?: unknown;
  }) => {
    if (!r.response.ok)
      throw new ShipmentApiError(
        r.response.status,
        r.error,
        r.response.headers.get("x-request-id"),
      );
    return r.data;
  };
  return {
    assignCustomer: async (body: ShipmentCustomerAssignment) =>
      readShipmentCustomerAssignment(
        result(
          await client.POST("/api/shipments/customer-assignment", { body }),
        ),
        body,
      ),
    list: async (query: ShipmentListQuery, signal?: AbortSignal) => {
      const body: ShipmentListQuery = {
        ...(query.stage ? { stage: query.stage } : {}),
        ...(query.q ? { q: query.q } : {}),
        ...(query.customerId ? { customerId: query.customerId } : {}),
        ...(query.shipmentQ ? { shipmentQ: query.shipmentQ } : {}),
        ...(query.quickFilter ? { quickFilter: query.quickFilter } : {}),
        ...(query.filters?.length ? { filters: query.filters } : {}),
        page: query.page,
        pageSize: query.pageSize,
      };
      if (!shipmentJsonFits(body)) throw new ShipmentApiError(413, null);
      return readShipmentPage(
        result(await client.POST("/api/shipments/search", { body, signal })),
      );
    },
    get: async (id: string, signal?: AbortSignal) =>
      readShipment(
        result(
          await client.GET("/api/shipments/{id}", {
            params: { path: { id } },
            signal,
          }),
        ),
      ),
    history: async (
      id: string,
      query: { page: 1; pageSize: 100 },
      signal?: AbortSignal,
    ) =>
      readShipmentHistory(
        result(
          await client.GET("/api/shipments/{id}/history", {
            params: {
              path: { id },
              query: { page: query.page, pageSize: query.pageSize },
            },
            signal,
          }),
        ),
      ),
  };
}
export type ShipmentApi = ReturnType<typeof createShipmentApi>;
export const shipmentApi = createShipmentApi();
