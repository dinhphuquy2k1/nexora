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
  formatAssignmentReconciliationError,
  ShipmentApiError,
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
  readonly submittedSnapshot: CustomerAssignmentShipment;
  readonly acceptedConfirmation: AssignmentConfirmation | null;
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
interface State {
  epoch: number;
  modalSessionId: number;
  isOpen: boolean;
  shipment: CustomerAssignmentShipment | null;
  selectedCustomer: Summary | null;
  confirmation: AssignmentConfirmation | null;
  phase: AssignmentPhase;
  writeOutcome: AssignmentWriteOutcome | null;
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
};

const observationMessages: Record<AssignmentObservation, string> = {
  "target-observed":
    "Kiện hàng hiện đang liên kết với khách hàng đã chọn. Vui lòng kiểm tra và xác nhận dữ liệu hiện tại.",
  "original-observed":
    "Kiện hàng hiện vẫn đang liên kết theo dữ liệu trước đó. Chưa thể xác định kết quả yêu cầu cập nhật.",
  "different-observed":
    "Liên kết khách hàng hiện tại đã thay đổi. Vui lòng kiểm tra dữ liệu mới nhất.",
};

const successMessages: Record<ShipmentAssignmentAction, string> = {
  ASSIGNED: "Đã gắn khách hàng cho kiện hàng.",
  REASSIGNED: "Đã thay đổi khách hàng liên kết.",
  UNCHANGED: "Kiện hàng đã được liên kết với khách hàng này.",
};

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

function mayAcknowledge(state: State): boolean {
  return (
    state.isOpen &&
    state.phase === "blocked" &&
    state.writeOutcome === "unknown" &&
    state.reconciliation === "verified" &&
    state.observation !== null &&
    state.operation !== null &&
    state.shipment !== null &&
    !state.denied &&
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
    publish({
      ...initial,
      epoch: live.epoch,
      modalSessionId: ++sequence.current.session,
      isOpen: true,
      shipment: captureShipment(shipment),
    });
    return true;
  }

  function closeSession(): boolean {
    const live = current.current;
    if (!ownsPresentation(state) || !live.isOpen || isBusy(live)) return false;
    publish(
      live.operation
        ? { ...live, isOpen: false }
        : {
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
            errorMessage:
              live.expired || live.denied ? live.errorMessage : null,
          },
    );
    return true;
  }

  function resumeRecovery(): boolean {
    if (
      !ownsOpportunity() ||
      state.isOpen ||
      state.phase !== "blocked" ||
      !state.operation
    )
      return false;
    publish({
      ...state,
      isOpen: true,
      modalSessionId: ++sequence.current.session,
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

  async function reconcile(
    operation: Operation,
    reviewed?: CustomerAssignmentShipment,
  ) {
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
    const linkageMatchesReview =
      reviewed && reviewed.customerId === shipment.customerId;
    if (live.writeOutcome === "unknown" && !linkageMatchesReview) {
      publish({
        ...observed,
        phase: "blocked",
        errorMessage: observationMessages[observation],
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
      errorMessage:
        completedWrite || live.writeOutcome === "unknown"
          ? null
          : live.rejectionMessage,
    });

    if (completedWrite && live.action) {
      const targetObserved = observation === "target-observed";
      toast.enqueue({
        id: `shipment-assignment-${toastPrefix}-${operation.identity.operationId}`,
        tone: targetObserved ? "success" : "info",
        message: targetObserved
          ? successMessages[live.action]
          : "Thao tác đã được xác nhận. Liên kết khách hàng hiện tại của kiện hàng đã thay đổi.",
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
      submittedSnapshot: state.shipment,
      acceptedConfirmation: state.confirmation,
    };
    publish({
      ...state,
      operation,
      phase: "writing",
      writeOutcome: null,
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

  function acknowledgeReconciliation(): boolean {
    if (
      !ownsOpportunity() ||
      !mayAcknowledge(state) ||
      !state.operation ||
      !state.shipment
    )
      return false;
    void reconcile(state.operation, state.shipment);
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
    canAcknowledgeReconciliation: mayAcknowledge(view),
    errorMessage: view.errorMessage,
    unresolvedOperation: view.operation?.identity ?? null,
    completion: view.completion,
    openSession,
    closeSession,
    selectCustomer,
    setConfirmation,
    submit,
    retryReconciliation,
    acknowledgeReconciliation,
    resumeRecovery,
    acknowledgeCompletion,
    accessBlock: view.expired
      ? ("authentication-required" as const)
      : view.denied
        ? ("write-forbidden" as const)
        : null,
  };
}
