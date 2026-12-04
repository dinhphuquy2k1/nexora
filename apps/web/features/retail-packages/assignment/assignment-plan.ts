import { isUuid } from "@nexora/shared/validation";
import type { AssignmentCommand, RetailRow } from "../types.ts";

export type AssignmentMode = "unassigned-only" | "assign-and-reassign";
export type AssignmentShipmentSnapshot = Pick<
  RetailRow,
  "id" | "trackingCode" | "productName"
> & {
  readonly expectedCustomerId: RetailRow["customerId"];
  readonly currentCustomer: RetailRow["customer"];
};

export const snapshotShipment = (
  row: RetailRow,
): AssignmentShipmentSnapshot => ({
  id: row.id,
  trackingCode: row.trackingCode,
  productName: row.productName,
  expectedCustomerId: row.customerId,
  currentCustomer: row.customer,
});

const MAX_SHIPMENTS = 100;

export function assignmentPlan<
  T extends AssignmentCommand["shipments"][number],
>(rows: readonly T[], customerId: string, mode: AssignmentMode) {
  const assigned = rows.filter((row) => row.expectedCustomerId === null);
  const unchanged = rows.filter((row) => row.expectedCustomerId === customerId);
  const reassigned = rows.filter(
    (row) =>
      row.expectedCustomerId !== null && row.expectedCustomerId !== customerId,
  );
  const submitted = rows.filter(
    (row) =>
      row.expectedCustomerId === null ||
      (mode === "assign-and-reassign" && row.expectedCustomerId !== customerId),
  );
  const skipped = rows.filter((row) => !submitted.includes(row));
  const key = JSON.stringify([
    customerId,
    mode,
    submitted.map(({ id, expectedCustomerId }) => [id, expectedCustomerId]),
  ]);
  return {
    assigned,
    unchanged,
    reassigned,
    submitted,
    skipped,
    customerId,
    mode,
    key,
  };
}

export function assignmentCommand(
  plan: ReturnType<typeof assignmentPlan>,
  confirmation: string,
): AssignmentCommand | null {
  const { submitted, customerId } = plan;
  if (
    !isUuid(customerId) ||
    submitted.length === 0 ||
    submitted.length > MAX_SHIPMENTS ||
    new Set(submitted.map(({ id }) => id)).size !== submitted.length ||
    submitted.some(
      ({ id, expectedCustomerId }) =>
        !isUuid(id) ||
        (expectedCustomerId !== null && !isUuid(expectedCustomerId)),
    )
  )
    return null;
  const confirmReassignment = submitted.some(
    (row) => row.expectedCustomerId !== null,
  );
  if (confirmReassignment && confirmation !== plan.key) return null;
  const shipments = submitted.map(({ id, expectedCustomerId }) =>
    Object.freeze({ id, expectedCustomerId }),
  );
  Object.freeze(shipments);
  return Object.freeze({ customerId, confirmReassignment, shipments });
}

export function updateSelection<T extends { id: string }>(
  selection: ReadonlyMap<string, T>,
  rows: readonly T[],
  checked: boolean,
): Map<string, T> | null {
  const next = new Map(selection);
  for (const row of rows) {
    if (!checked) next.delete(row.id);
    else if (!next.has(row.id)) next.set(row.id, row);
  }
  return next.size <= MAX_SHIPMENTS ? next : null;
}

export function reconcileAssignment(
  command: AssignmentCommand,
  observed: readonly (string | null)[],
) {
  if (observed.length !== command.shipments.length) return "unknown";
  if (observed.every((id) => id === command.customerId)) return "target";
  if (
    observed.every((id, i) => id === command.shipments[i]?.expectedCustomerId)
  )
    return "original";
  return "changed";
}
