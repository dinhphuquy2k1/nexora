"use client";

import { useId, useLayoutEffect, useRef, useState } from "react";
import { useToast } from "@nexora/ui";
import { CustomerStatus } from "@nexora/shared";
import { getCurrentSessionEpoch } from "../../lib/api/workspace-auth.ts";
import type { Summary } from "../customers/types.ts";
import type {
  AssignmentConfirmation,
  CustomerAssignmentShipment,
} from "./CustomerAssignmentModal";
import { shipmentApi, type ShipmentApi } from "./api.ts";
import {
  assignmentFailure,
  assignmentUpdateErrorMessage,
  formatAssignmentReconciliationError,
  ShipmentApiError,
  pendingAssignmentMessage,
} from "./errors.ts";
import { toRetailRow } from "./row.ts";
import {
  buildAssignmentCommand,
  classifyAssignmentObservation,
  hasValidAssignmentProjection,
  matchesAssignmentConfirmation,
  sameAssignmentUuid,
  type AssignmentObservation,
} from "./shipment-assignment-policy.ts";
import type {
  ShipmentAssignmentAction,
  ShipmentCustomerAssignment,
  ShipmentDetail,
} from "./types.ts";

export type AssignmentPhase = "idle" | "writing" | "reconciling" | "blocked";
export type AssignmentWriteOutcome = "confirmed" | "rejected" | "unknown";
export type AssignmentReconciliation =
  | "idle"
  | "reading"
  | "verified"
  | "unresolved";
export type AssignmentOperationIdentity = {
  readonly operationId: number;
  readonly modalSessionId: number;
  readonly workspaceEpoch: number;
  readonly shipmentId: string;
};
type Operation = {
  readonly identity: AssignmentOperationIdentity;
  readonly command: ShipmentCustomerAssignment;
};
export type AssignmentCompletion = Omit<
  AssignmentOperationIdentity,
  "modalSessionId"
> & {
  readonly originModalSessionId: number;
  readonly presentationSessionId: number;
  readonly authoritativeShipment: ShipmentDetail;
  readonly observation: AssignmentObservation;
} & (
    | {
        readonly writeOutcome: "confirmed";
        readonly action: ShipmentAssignmentAction;
      }
    | { readonly writeOutcome: "rejected" | "unknown" }
  );
type Recovery = Pick<
  State,
  | "shipment"
  | "selectedCustomer"
  | "writeOutcome"
  | "returnedServerError"
  | "reconciliation"
  | "observation"
  | "errorMessage"
  | "rejectionMessage"
  | "action"
  | "inactiveTargets"
> & { readonly operation: Operation };

interface State {
  epoch: number;
  modalSessionId: number;
  isOpen: boolean;
  shipment: CustomerAssignmentShipment | null;
  selectedCustomer: Summary | null;
  confirmation: AssignmentConfirmation | null;
  phase: AssignmentPhase;
  writeOutcome: AssignmentWriteOutcome | null;
  returnedServerError: boolean;
  reconciliation: AssignmentReconciliation;
  observation: AssignmentObservation | null;
  errorMessage: string | null;
  operation: Operation | null;
  rejectionMessage: string | null;
  action: ShipmentAssignmentAction | null;
  denied: boolean;
  expired: boolean;
  inactiveTargets: readonly string[];
  completion: AssignmentCompletion | null;
  recoveries: ReadonlyMap<string, Recovery>;
}

const initial: State = {
  epoch: 0,
  modalSessionId: 0,
  isOpen: false,
  shipment: null,
  selectedCustomer: null,
  confirmation: null,
  phase: "idle",
  writeOutcome: null,
  returnedServerError: false,
  reconciliation: "idle",
  observation: null,
  errorMessage: null,
  operation: null,
  rejectionMessage: null,
  action: null,
  denied: false,
  expired: false,
  inactiveTargets: [],
  completion: null,
  recoveries: new Map(),
};

const changedLinkageMessage = "Liên kết khách hàng của kiện hàng đã thay đổi.";

const successMessage = "Cập nhật khách hàng thành công.";
const refreshedMessage = "Thông tin khách hàng đã được làm mới.";

function isBusy(state: State): boolean {
  return state.phase === "writing" || state.phase === "reconciling";
}

function mayEdit(state: State): boolean {
  return (
    state.isOpen &&
    state.phase === "idle" &&
    !state.operation &&
    !state.denied &&
    !state.expired &&
    state.completion === null
  );
}

function captureShipment(
  shipment: CustomerAssignmentShipment,
): CustomerAssignmentShipment {
  return {
    id: shipment.id.toLowerCase(),
    customerId: shipment.customerId?.toLowerCase() ?? null,
    customer: shipment.customer
      ? { ...shipment.customer, id: shipment.customer.id.toLowerCase() }
      : null,
    trackingCode: shipment.trackingCode,
    carrierLabel: shipment.carrierLabel,
    productName: shipment.productName,
  };
}

function mayRetry(state: State): boolean {
  return (
    state.isOpen &&
    state.phase === "blocked" &&
    state.reconciliation === "unresolved" &&
    state.operation !== null &&
    !state.expired
  );
}

export interface UseShipmentCustomerAssignmentOptions {
  readonly api?: Pick<ShipmentApi, "assignCustomer" | "get">;
}

export function useShipmentCustomerAssignment({
  api = shipmentApi,
}: UseShipmentCustomerAssignmentOptions = {}) {
  const toast = useToast();
  const toastPrefix = useId();
  const [state, setState] = useState(initial);
  const current = useRef(initial);
  const mounted = useRef(false);
  const sequence = useRef({ session: 0, operation: 0, readAttempt: 0 });
  // Token identity is unique per reconciliation attempt, even for the same operation.
  const readOwner = useRef<{ id: number; controller: AbortController } | null>(
    null,
  );

  function publish(next: State) {
    current.current = next;
    setState(next);
  }

  useLayoutEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      const read = readOwner.current;
      readOwner.current = null;
      read?.controller.abort();
    };
  }, []);

  useLayoutEffect(() => {
    const epoch = getCurrentSessionEpoch();
    if (epoch !== current.current.epoch) {
      const read = readOwner.current;
      readOwner.current = null;
      publish({
        ...initial,
        epoch,
        modalSessionId: ++sequence.current.session,
      });
      read?.controller.abort();
    }
  });

  function ownsEpoch(epoch: number): boolean {
    return (
      mounted.current &&
      epoch > 0 &&
      epoch === current.current.epoch &&
      epoch === getCurrentSessionEpoch()
    );
  }

  function ownsOperation(operation: Operation): boolean {
    return (
      ownsEpoch(operation.identity.workspaceEpoch) &&
      current.current.operation === operation
    );
  }

  function ownsPresentation(view: State): boolean {
    return (
      ownsEpoch(view.epoch) &&
      current.current.modalSessionId === view.modalSessionId
    );
  }

  function ownsOpportunity(): boolean {
    return ownsPresentation(state) && current.current === state;
  }

  function reserveSharingBatch(
    epoch: number,
    shipments: readonly CustomerAssignmentShipment[],
    target: Summary,
  ) {
    const live = current.current;
    if (
      !ownsEpoch(epoch) ||
      live.isOpen ||
      live.operation ||
      live.completion ||
      live.denied ||
      live.expired ||
      target.status !== CustomerStatus.ACTIVE ||
      shipments.some(
        (shipment) =>
          shipment.customerId !== null ||
          !hasValidAssignmentProjection(shipment) ||
          live.recoveries.has(shipment.id.toLowerCase()),
      )
    )
      return null;
    const operations = new Map<string, Operation>();
    const recoveries = new Map(live.recoveries);
    for (const row of shipments) {
      const shipment = captureShipment(row);
      const shipmentId = shipment.id;
      const operation: Operation = {
        identity: {
          workspaceEpoch: epoch,
          modalSessionId: live.modalSessionId,
          operationId: ++sequence.current.operation,
          shipmentId,
        },
        command: {
          customerId: target.id,
          confirmReassignment: false,
          shipments: [{ id: shipmentId, expectedCustomerId: null }],
        },
      };
      operations.set(shipmentId, operation);
      recoveries.set(shipmentId, {
        shipment,
        selectedCustomer: target,
        operation,
        writeOutcome: "unknown",
        returnedServerError: false,
        reconciliation: "unresolved",
        observation: null,
        errorMessage: pendingAssignmentMessage,
        rejectionMessage: null,
        action: null,
        inactiveTargets: [],
      });
    }
    publish({ ...live, recoveries });
    return (id: string, settle: "release" | "returned-error") => {
      if (!ownsEpoch(epoch)) return;
      const state = current.current;
      const entry = state.recoveries.get(id);
      if (!entry || entry.operation !== operations.get(id)) return;
      const next = new Map(state.recoveries);
      if (settle === "release") next.delete(id);
      else next.set(id, { ...entry, returnedServerError: true });
      publish({ ...state, recoveries: next });
    };
  }

  function observeSharingLinkage(
    epoch: number,
    rows: readonly Pick<CustomerAssignmentShipment, "id" | "customerId">[],
  ) {
    if (!ownsEpoch(epoch)) return;
    const live = current.current;
    const recoveries = new Map(live.recoveries);
    for (const row of rows) {
      const id = row.id.toLowerCase();
      const entry = recoveries.get(id);
      if (entry?.writeOutcome !== "unknown") continue;
      const observation = classifyAssignmentObservation(
        entry.operation.command,
        row,
      );
      if (observation !== "original-observed" || entry.returnedServerError)
        recoveries.delete(id);
    }
    if (recoveries.size !== live.recoveries.size)
      publish({ ...live, recoveries });
  }

  function recordSharingAccess(
    epoch: number,
    reason: "forbidden" | "unauthenticated",
  ) {
    if (!ownsEpoch(epoch)) return;
    const live = current.current;
    publish({
      ...live,
      denied: live.denied || reason === "forbidden",
      expired: live.expired || reason === "unauthenticated",
    });
  }

  function openSession(shipment: CustomerAssignmentShipment): boolean {
    const live = current.current;
    if (
      !ownsOpportunity() ||
      live.isOpen ||
      live.operation ||
      live.completion ||
      live.denied ||
      live.expired ||
      !hasValidAssignmentProjection(shipment)
    )
      return false;
    const snapshot = captureShipment(shipment);
    const recovery = live.recoveries.get(snapshot.id);
    const recoveries = new Map(live.recoveries);
    recoveries.delete(snapshot.id);
    publish({
      ...initial,
      epoch: live.epoch,
      modalSessionId: ++sequence.current.session,
      isOpen: true,
      shipment: snapshot,
      ...recovery,
      phase: recovery ? "blocked" : "idle",
      recoveries,
    });
    return true;
  }

  function closeSession(): boolean {
    const live = current.current;
    if (!ownsPresentation(state) || !live.isOpen || isBusy(live)) return false;
    const recoveries = new Map(live.recoveries);
    if (live.operation) {
      recoveries.set(live.operation.identity.shipmentId, {
        operation: live.operation,
        shipment: live.shipment,
        selectedCustomer: live.selectedCustomer,
        writeOutcome: live.writeOutcome,
        returnedServerError: live.returnedServerError,
        reconciliation: live.reconciliation,
        observation: live.observation,
        errorMessage: live.errorMessage,
        rejectionMessage: live.rejectionMessage,
        action: live.action,
        inactiveTargets: live.inactiveTargets,
      });
    }
    publish({
      ...initial,
      epoch: live.epoch,
      modalSessionId: ++sequence.current.session,
      denied: live.denied,
      expired: live.expired,
      completion: live.completion,
      phase: live.expired || live.denied ? "blocked" : "idle",
      writeOutcome:
        live.completion || live.expired || live.denied
          ? live.writeOutcome
          : null,
      errorMessage: live.expired || live.denied ? live.errorMessage : null,
      recoveries,
    });
    return true;
  }

  function selectCustomer(next: Summary | null): boolean {
    const live = current.current;
    if (
      !ownsPresentation(state) ||
      !mayEdit(live) ||
      (next &&
        live.inactiveTargets.some((id) => sameAssignmentUuid(id, next.id)))
    )
      return false;
    const sameTarget =
      sameAssignmentUuid(live.selectedCustomer?.id, next?.id) &&
      live.selectedCustomer?.status === next?.status;
    publish({
      ...live,
      selectedCustomer: next ? { ...next } : null,
      confirmation: sameTarget ? live.confirmation : null,
      errorMessage: null,
    });
    return true;
  }

  function setConfirmation(next: AssignmentConfirmation | null): boolean {
    if (!ownsOpportunity() || !mayEdit(state) || !state.shipment) return false;
    if (
      next &&
      (state.selectedCustomer?.status !== CustomerStatus.ACTIVE ||
        !matchesAssignmentConfirmation(
          state.shipment,
          state.selectedCustomer,
          next,
        ))
    )
      return false;
    publish({ ...state, confirmation: next ? { ...next } : null });
    return true;
  }

  async function reconcile(operation: Operation) {
    if (!ownsOperation(operation) || readOwner.current) return;
    const writeOutcome = current.current.writeOutcome;
    if (!writeOutcome) return;
    const read = {
      id: ++sequence.current.readAttempt,
      controller: new AbortController(),
    };
    readOwner.current = read;
    publish({
      ...current.current,
      phase: "reconciling",
      reconciliation: "reading",
    });
    let detail: ShipmentDetail;
    let shipment: CustomerAssignmentShipment;
    try {
      detail = await api.get(
        operation.identity.shipmentId,
        read.controller.signal,
      );
      if (
        !sameAssignmentUuid(detail.id, operation.identity.shipmentId) ||
        !hasValidAssignmentProjection(detail)
      )
        throw Error("MALFORMED_RESPONSE");
      shipment = captureShipment(toRetailRow(detail, "integer"));
    } catch (error) {
      if (!ownsOperation(operation) || readOwner.current?.id !== read.id)
        return;
      readOwner.current = null;
      const live = current.current;
      const status = error instanceof ShipmentApiError ? error.status : 0;
      const unavailable = status === 404 || status === 403 || status === 401;
      publish({
        ...live,
        phase: "blocked",
        reconciliation: "unresolved",
        observation: null,
        confirmation: null,
        shipment: unavailable ? null : live.shipment,
        expired: live.expired || status === 401,
        denied: live.denied || status === 403,
        selectedCustomer: unavailable ? null : live.selectedCustomer,
        errorMessage: formatAssignmentReconciliationError(writeOutcome, error),
      });
      return;
    }
    if (!ownsOperation(operation) || readOwner.current?.id !== read.id) return;
    readOwner.current = null;
    const live = current.current;
    const observation = classifyAssignmentObservation(
      operation.command,
      shipment,
    );
    const observed = {
      ...live,
      shipment,
      observation,
      reconciliation: "verified" as const,
      confirmation: null,
    };
    // An original snapshot can be read before an ambiguous POST acquires the
    // owner lock. The correlated API error is emitted after the handler's
    // awaited transaction has finished. Otherwise the client must keep the guard.
    if (
      live.writeOutcome === "unknown" &&
      observation === "original-observed" &&
      !live.returnedServerError
    ) {
      publish({
        ...observed,
        phase: "blocked",
        reconciliation: "unresolved",
        errorMessage: pendingAssignmentMessage,
      });
      return;
    }
    const { operationId, workspaceEpoch, shipmentId, modalSessionId } =
      operation.identity;
    const receipt = {
      operationId,
      workspaceEpoch,
      shipmentId,
      originModalSessionId: modalSessionId,
      presentationSessionId: live.modalSessionId,
      authoritativeShipment: detail,
      observation,
    };
    const completedWrite =
      live.writeOutcome === "confirmed" && live.action !== null;
    let completion: AssignmentCompletion | null = null;
    if (completedWrite && live.action)
      completion = {
        ...receipt,
        writeOutcome: "confirmed",
        action: live.action,
      };
    else if (
      live.writeOutcome === "rejected" ||
      live.writeOutcome === "unknown"
    )
      completion = { ...receipt, writeOutcome: live.writeOutcome };
    const targetObserved = observation === "target-observed";
    const observedUnknownTarget =
      live.writeOutcome === "unknown" && targetObserved;
    let errorMessage = live.rejectionMessage;
    if (live.writeOutcome === "unknown") {
      if (observation === "different-observed")
        errorMessage = changedLinkageMessage;
      if (observation === "original-observed")
        errorMessage = assignmentUpdateErrorMessage;
    }
    publish({
      ...observed,
      phase: live.denied ? "blocked" : "idle",
      operation: null,
      completion,
      selectedCustomer:
        completedWrite ||
        sameAssignmentUuid(live.selectedCustomer?.id, shipment.customerId)
          ? null
          : live.selectedCustomer,
      errorMessage,
    });

    if (completedWrite || observedUnknownTarget) {
      const succeeded = completedWrite && targetObserved;
      toast.enqueue({
        id: `shipment-assignment-${toastPrefix}-${operation.identity.operationId}`,
        tone: succeeded ? "success" : "info",
        message: succeeded ? successMessage : refreshedMessage,
      });
    }
  }

  async function write(operation: Operation) {
    let action: ShipmentAssignmentAction;
    try {
      const result = await api.assignCustomer(operation.command);
      const outcome = result.results[0];
      if (!outcome) throw Error("MALFORMED_RESPONSE");
      action = outcome.action;
    } catch (error) {
      if (!ownsOperation(operation)) return;
      const failure = assignmentFailure(error);
      const status = error instanceof ShipmentApiError ? error.status : 0;
      const live = current.current;
      const mustRead =
        failure.outcome === "unknown" ||
        status === 409 ||
        status === 404 ||
        status === 403;
      const expired = failure.reason === "unauthenticated";
      const denied = failure.reason === "forbidden";
      const inactive = failure.reason === "customer-inactive";
      publish({
        ...live,
        writeOutcome: failure.outcome,
        returnedServerError: failure.returnedServerError,
        confirmation: null,
        errorMessage: failure.message,
        rejectionMessage:
          failure.outcome === "rejected" ? failure.message : null,
        phase: mustRead ? "reconciling" : expired ? "blocked" : "idle",
        operation: mustRead ? operation : null,
        shipment: expired ? null : live.shipment,
        denied,
        expired,
        selectedCustomer:
          expired || inactive || status === 404 ? null : live.selectedCustomer,
        inactiveTargets: inactive
          ? [...live.inactiveTargets, operation.command.customerId]
          : live.inactiveTargets,
      });
      if (mustRead) await reconcile(operation);
      return;
    }
    if (!ownsOperation(operation)) return;
    publish({
      ...current.current,
      phase: "reconciling",
      writeOutcome: "confirmed",
      action,
    });
    await reconcile(operation);
  }

  function submit(): boolean {
    if (!ownsOpportunity() || !mayEdit(state) || !state.shipment) return false;
    const decision = buildAssignmentCommand(
      state.shipment,
      state.selectedCustomer,
      state.confirmation,
    );
    if (
      !decision.ok ||
      state.inactiveTargets.includes(decision.command.customerId)
    )
      return false;
    const operation: Operation = {
      identity: {
        operationId: ++sequence.current.operation,
        modalSessionId: state.modalSessionId,
        workspaceEpoch: state.epoch,
        shipmentId: state.shipment.id,
      },
      command: decision.command,
    };
    publish({
      ...state,
      operation,
      phase: "writing",
      writeOutcome: null,
      returnedServerError: false,
      reconciliation: "idle",
      observation: null,
      rejectionMessage: null,
      errorMessage: null,
      action: null,
    });
    void write(operation);
    return true;
  }

  function retryReconciliation(): boolean {
    if (!ownsOpportunity() || !mayRetry(state) || !state.operation)
      return false;
    void reconcile(state.operation);
    return true;
  }

  function acknowledgeCompletion(
    identity: Pick<AssignmentCompletion, "workspaceEpoch" | "operationId">,
  ): boolean {
    const receipt = state.completion;
    const live = current.current;
    if (
      !receipt ||
      !ownsEpoch(receipt.workspaceEpoch) ||
      live.completion !== receipt ||
      identity.workspaceEpoch !== receipt.workspaceEpoch ||
      identity.operationId !== receipt.operationId
    )
      return false;
    publish({ ...live, completion: null });
    return true;
  }

  const hasCurrentEpoch =
    state.epoch > 0 && state.epoch === getCurrentSessionEpoch();
  const view = hasCurrentEpoch ? state : initial;
  const decision =
    view.shipment &&
    buildAssignmentCommand(
      view.shipment,
      view.selectedCustomer,
      view.confirmation,
    );
  return {
    isOpen: view.isOpen,
    modalSessionId: view.modalSessionId,
    shipment: view.shipment,
    selectedCustomer: view.selectedCustomer,
    confirmation: view.confirmation,
    phase: view.phase,
    writeOutcome: view.writeOutcome,
    reconciliation: view.reconciliation,
    observation: view.observation,
    busy: isBusy(view),
    blocked:
      !hasCurrentEpoch ||
      view.phase !== "idle" ||
      view.denied ||
      view.expired ||
      view.completion !== null,
    canSubmit:
      mayEdit(view) &&
      !!decision &&
      decision.ok &&
      !view.inactiveTargets.includes(decision.command.customerId),
    canClose: view.isOpen && !isBusy(view),
    canRetryReconciliation: mayRetry(view),
    errorMessage: view.errorMessage,
    unresolvedOperation: view.operation?.identity ?? null,
    pendingShipmentIds: Array.from(view.recoveries.keys()),
    completion: view.completion,
    openSession,
    closeSession,
    selectCustomer,
    setConfirmation,
    submit,
    retryReconciliation,
    acknowledgeCompletion,
    reserveSharingBatch,
    observeSharingLinkage,
    recordSharingAccess,
    accessBlock: view.expired
      ? ("authentication-required" as const)
      : view.denied
        ? ("write-forbidden" as const)
        : null,
  };
}
