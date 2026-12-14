import { isUuid } from "@nexora/shared/validation";
import type { ShipmentApi } from "../retail-packages/api.ts";
import { assignmentFailure } from "../retail-packages/errors.ts";
import {
  hasValidAssignmentProjection,
  sameAssignmentUuid,
} from "../retail-packages/shipment-assignment-policy.ts";

type AssignmentApi = Pick<ShipmentApi, "assignCustomer" | "get">;

export type AssignmentSettlement =
  | {
      readonly id: string;
      readonly outcome: "confirmed" | "observed" | "changed";
      readonly customerId: string;
    }
  | {
      readonly id: string;
      readonly outcome: "access";
    }
  | {
      readonly id: string;
      readonly outcome: "rejected" | "unknown";
      readonly rateLimited?: true;
    };

export interface BatchAssignmentGuard {
  reserve(
    customerId: string,
    ids: readonly string[],
  ): ((id: string, settle: "release" | "returned-error") => void) | null;
  onAccess(reason: "forbidden" | "unauthenticated"): void;
}

const assignmentBatchLimit = 100; // Existing ShipmentCustomerAssignmentDto maxItems.

export async function saveUnlinkedAssignments(
  drafts: ReadonlyMap<string, string>,
  api: AssignmentApi,
  signal: AbortSignal,
  ownsSession: () => boolean,
  guard?: BatchAssignmentGuard,
): Promise<AssignmentSettlement[]> {
  const groups = new Map<string, string[]>();
  const ids = new Set<string>();
  for (const [shipmentId, targetId] of drafts) {
    const id = shipmentId.toLowerCase();
    const customerId = targetId.toLowerCase();
    if (!isUuid(id) || !isUuid(customerId) || ids.has(id)) {
      throw new Error("Invalid unlinked assignment draft.");
    }
    ids.add(id);
    const group = groups.get(customerId) ?? [];
    group.push(id);
    groups.set(customerId, group);
  }
  const settlements: AssignmentSettlement[] = [];
  let readsRemaining = assignmentBatchLimit;
  const current = () => !signal.aborted && ownsSession();

  for (const [customerId, shipmentIds] of groups) {
    for (
      let start = 0;
      start < shipmentIds.length;
      start += assignmentBatchLimit
    ) {
      if (!current()) return settlements;
      const batch = shipmentIds.slice(start, start + assignmentBatchLimit);
      const settle = guard?.reserve(customerId, batch);
      if (guard && !settle) {
        settlements.push(
          ...batch.map((id) => ({ id, outcome: "rejected" as const })),
        );
        continue;
      }
      let failure;
      try {
        await api.assignCustomer({
          customerId,
          confirmReassignment: false,
          shipments: batch.map((id) => ({ id, expectedCustomerId: null })),
        });
      } catch (error) {
        failure = assignmentFailure(error);
      }
      if (!current()) return settlements;
      if (failure?.returnedServerError)
        for (const id of batch) settle?.(id, "returned-error");
      if (failure?.outcome !== "unknown")
        for (const id of batch) settle?.(id, "release");
      if (!failure) {
        settlements.push(
          ...batch.map((id) => ({
            id,
            customerId,
            outcome: "confirmed" as const,
          })),
        );
        continue;
      }
      if (failure.reason === "rate-limited") {
        settlements.push(
          ...batch.map((id) => ({
            id,
            outcome: "rejected" as const,
            rateLimited: true as const,
          })),
        );
        return settlements;
      }
      if (
        failure.reason === "forbidden" ||
        failure.reason === "unauthenticated"
      ) {
        guard?.onAccess(failure.reason);
        settlements.push(
          ...batch.map((id) => ({ id, outcome: "access" as const })),
        );
        return settlements;
      }
      for (const [index, id] of batch.entries()) {
        if (!current()) return settlements;
        const requiresRead =
          failure.outcome === "unknown" || failure.reason === "conflict";
        if (requiresRead && readsRemaining > 0) {
          --readsRemaining;
          try {
            const row = await api.get(id, signal);
            if (!current()) return settlements;
            if (
              sameAssignmentUuid(row.id, id) &&
              hasValidAssignmentProjection(row)
            ) {
              if (row.customerId) {
                settle?.(id, "release");
                settlements.push({
                  id,
                  customerId: row.customerId.toLowerCase(),
                  outcome: sameAssignmentUuid(row.customerId, customerId)
                    ? "observed"
                    : "changed",
                });
                continue;
              }
              if (row.customerId === null && failure.returnedServerError) {
                settle?.(id, "release");
                settlements.push({ id, outcome: "rejected" });
                continue;
              }
            }
          } catch (error) {
            if (!current()) return settlements;
            const readFailure = assignmentFailure(error);
            if (readFailure.reason === "rate-limited") {
              settlements.push(
                ...batch.slice(index).map((remainingId) => ({
                  id: remainingId,
                  outcome: failure.outcome,
                  rateLimited: true as const,
                })),
              );
              return settlements;
            }
            if (
              readFailure.reason === "unauthenticated" ||
              readFailure.reason === "forbidden"
            ) {
              guard?.onAccess(readFailure.reason);
              settlements.push({ id, outcome: "access" });
              return settlements;
            }
          }
        }
        settlements.push({
          id,
          outcome: failure.outcome === "unknown" ? "unknown" : "rejected",
        });
      }
    }
  }
  return settlements;
}
