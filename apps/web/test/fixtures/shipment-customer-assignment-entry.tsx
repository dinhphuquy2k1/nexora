import { act, StrictMode, useLayoutEffect, useState } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { ToastProvider } from "@nexora/ui";
import { CustomerStatus } from "@nexora/shared";
import {
  registerWorkspaceAuthBoundary,
  getCurrentSessionEpoch,
  startNewWorkspaceSession,
} from "../../lib/api/workspace-auth.ts";
import { CustomerAssignmentModal } from "../../features/retail-packages/CustomerAssignmentModal.tsx";
import { ShipmentApiError } from "../../features/retail-packages/errors.ts";
import { readShipmentCustomerAssignment } from "../../features/retail-packages/response.ts";
import { toRetailRow } from "../../features/retail-packages/row.ts";
import { useShipmentCustomerAssignment } from "../../features/retail-packages/useShipmentCustomerAssignment.ts";
import {
  shipmentApi,
  type ShipmentApi,
} from "../../features/retail-packages/api.ts";
import type { Summary } from "../../features/customers/types.ts";
import type {
  ShipmentCustomerAssignment,
  ShipmentCustomerAssignmentResult,
  ShipmentDetail,
} from "../../features/retail-packages/types.ts";
import { FIXTURE_DETAILS } from "./retail-packages.ts";

const uuid = (index: number) =>
  `12345678-abcd-4000-8000-${String(index).padStart(12, "0")}`;
const customers: Summary[] = [1, 2, 3, 4].map((index) => ({
  id: uuid(index),
  name: "Khách hàng mẫu",
  code: `KH000${index}`,
  status: index === 4 ? CustomerStatus.INACTIVE : CustomerStatus.ACTIVE,
  statusLabel: index === 4 ? "Ngừng hoạt động" : "Đang hoạt động",
  phone: "0900000000",
  email: null,
  note: null,
  createdAt: "2026-12-06T00:00:00Z",
  updatedAt: "2026-12-06T00:00:00Z",
}));
function detail(shipment: number, customer: number | null): ShipmentDetail {
  const linked = customer === null ? null : customers[customer];
  return {
    ...FIXTURE_DETAILS[0]!,
    id: uuid(shipment + 10),
    customerId: linked?.id ?? null,
    customer: linked
      ? {
          id: linked.id,
          name: linked.name,
          code: linked.code,
          status: linked.status,
        }
      : null,
  };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
}
const posts: {
  body: ShipmentCustomerAssignment;
  raw: ReturnType<typeof deferred<unknown>>;
}[] = [];
const reads: {
  id: string;
  signal?: AbortSignal;
  gate: ReturnType<typeof deferred<ShipmentDetail>>;
}[] = [];
const api: Pick<ShipmentApi, "assignCustomer" | "get"> = {
  async assignCustomer(body) {
    const raw = deferred<unknown>();
    posts.push({ body, raw });
    return readShipmentCustomerAssignment(await raw.promise, body);
  },
  get(id, signal) {
    const gate = deferred<ShipmentDetail>();
    reads.push({ id, signal, gate });
    return gate.promise;
  },
};
const httpMode = new URLSearchParams(location.search).get("mode") === "http";
let httpSettled = 0;
let notifications = 0;
let unregisterAuth: (() => void) | undefined;
function bindAuth() {
  unregisterAuth?.();
  unregisterAuth = registerWorkspaceAuthBoundary(() => {
    notifications += 1;
  });
}
const httpApi: Pick<ShipmentApi, "assignCustomer" | "get"> = {
  assignCustomer: (body) =>
    shipmentApi.assignCustomer(body).finally(() => {
      httpSettled += 1;
    }),
  get: (id, signal) =>
    shipmentApi.get(id, signal).finally(() => {
      httpSettled += 1;
    }),
};
if (httpMode) bindAuth();
let probeEpoch = false;
const epochViews: unknown[] = [];
type Controller = ReturnType<typeof useShipmentCustomerAssignment>;
let latest: Controller;
let retained: Controller;
let refreshEpoch: () => void;
let toggleOwner: () => void;
const completions: NonNullable<Controller["completion"]>[] = [];
const consumed = new Set<string>();
const fixture = {
  customers: customers.map((c) => c.id),
  detail,
  get state() {
    const { shipment, selectedCustomer, ...state } = latest;
    return {
      ...state,
      customerId: shipment?.customerId,
      shipmentId: shipment?.id,
      target: selectedCustomer?.id ?? null,
      posts: posts.map((p) => p.body),
      reads: reads.map((r) => ({ id: r.id, aborted: r.signal?.aborted })),
      completions,
      notifications,
      httpSettled,
      epochViews,
      toast: [...document.querySelectorAll("[data-toast-message]")].map(
        (element) => element.textContent,
      ),
    };
  },
  async run(name: string, ...args: unknown[]) {
    let result: unknown;
    const invoke = async () => {
      const [a, b, c] = args as [number, number | null, string | undefined];
      switch (name) {
        case "reserve-sharing": {
          result = Boolean(
            latest.reserveSharingBatch(
              getCurrentSessionEpoch(),
              [toRetailRow(detail(a, null), "integer")],
              customers[b ?? 0]!,
            ),
          );
          break;
        }
        case "deny-sharing":
          latest.recordSharingAccess(
            getCurrentSessionEpoch(),
            b === 401 ? "unauthenticated" : "forbidden",
          );
          break;
        case "open":
          result = latest.openSession(toRetailRow(detail(a, b), "integer"));
          break;
        case "open-mutated-input": {
          const row = { ...toRetailRow(detail(a, b), "integer") };
          result = latest.openSession(row);
          row.id = uuid(99);
          row.customerId = customers[2]!.id;
          break;
        }
        case "consume": {
          const receipt = latest.completion;
          if (!receipt) throw Error("Expected pending receipt");
          const identity = {
            workspaceEpoch: receipt.workspaceEpoch,
            operationId: receipt.operationId,
          };
          result = [
            latest.acknowledgeCompletion({
              ...identity,
              operationId: identity.operationId + 1,
            }),
            latest.acknowledgeCompletion(identity),
            latest.acknowledgeCompletion(identity),
          ];
          break;
        }
        case "stale-consume":
          if (!retained.completion) throw Error("Expected retained receipt");
          result = retained.acknowledgeCompletion(retained.completion);
          break;
        case "close-before-commit": {
          const previous = latest;
          reads[a]!.gate.resolve(detail(0, b));
          await Promise.resolve();
          result = previous.closeSession();
          break;
        }
        case "close":
          result = latest.closeSession();
          break;
        case "select":
          result = latest.selectCustomer(customers[a] ?? null);
          break;
        case "confirm":
        case "stale-confirm": {
          const s = latest.shipment;
          const target = latest.selectedCustomer;
          if (!s?.customerId || !target)
            throw Error("confirmation fixture requires linked draft");
          const controller = name === "confirm" ? latest : retained;
          result = controller.setConfirmation({
            shipmentId: s.id,
            expectedCustomerId: s.customerId,
            targetCustomerId: target.id,
          });
          break;
        }
        case "retain":
          retained = latest;
          break;
        case "stale-select":
          result = retained.selectCustomer(customers[a] ?? null);
          break;
        case "stale-submit":
          result = retained.submit();
          break;
        case "stale-close":
          result = retained.closeSession();
          break;
        case "change-submit":
          result = [
            latest.selectCustomer(customers[a] ?? null),
            latest.submit(),
          ];
          break;
        case "submit":
          result = latest.submit();
          break;
        case "double-submit":
          result = [latest.submit(), latest.submit(), latest.closeSession()];
          break;
        case "retry":
          result = [latest.retryReconciliation(), latest.retryReconciliation()];
          break;
        case "post-ok": {
          const post = posts[a]!;
          const item = post.body.shipments[0]!;
          let action: ShipmentCustomerAssignmentResult["results"][number]["action"] =
            "ASSIGNED";
          if (item.expectedCustomerId === post.body.customerId)
            action = "UNCHANGED";
          else if (item.expectedCustomerId) action = "REASSIGNED";
          const response: ShipmentCustomerAssignmentResult = {
            requestedCount: 1,
            updatedCount: action === "UNCHANGED" ? 0 : 1,
            assignedCount: action === "ASSIGNED" ? 1 : 0,
            reassignedCount: action === "REASSIGNED" ? 1 : 0,
            unchangedCount: action === "UNCHANGED" ? 1 : 0,
            customer: customers.find(
              (value) => value.id === post.body.customerId,
            )!,
            results: [{ shipmentId: item.id, action }],
          };
          post.raw.resolve(
            c === "malformed" ? { ...response, updatedCount: 0 } : response,
          );
          break;
        }
        case "post-fail":
          posts[a]!.raw.reject(
            b === null
              ? Error("private synthetic transport detail")
              : new ShipmentApiError(b, { code: c }),
          );
          break;
        case "malformed-read": {
          reads[a]!.gate.resolve({ ...detail(0, b), customer: null });
          break;
        }
        case "read-and-submit-before-commit": {
          const previous = latest;
          reads[a]!.gate.resolve(detail(0, b));
          await Promise.resolve();
          result = previous.submit();
          break;
        }
        case "read-ok": {
          const shipment = typeof c === "string" ? Number(c) : 0;
          reads[a]!.gate.resolve(detail(shipment, b));
          break;
        }
        case "read-fail":
          reads[a]!.gate.reject(
            b === null
              ? Error("private synthetic read detail")
              : new ShipmentApiError(b, {}),
          );
          break;
        case "switch-epoch":
          startNewWorkspaceSession();
          if (httpMode) bindAuth();
          probeEpoch = true;
          refreshEpoch();
          break;
        case "toggle-owner":
          toggleOwner();
          break;
        default:
          throw Error(`Unknown fixture action: ${name}`);
      }
    };
    if (httpMode) await flushSync(invoke);
    else await act(invoke);
    return { result, state: fixture.state };
  },
};

function ControllerHarness() {
  const controller = useShipmentCustomerAssignment({
    api: httpMode ? httpApi : api,
  });
  const [, setEpochRender] = useState(0);
  useLayoutEffect(() => {
    if (probeEpoch) {
      probeEpoch = false;
      const {
        isOpen,
        shipment,
        selectedCustomer,
        confirmation,
        completion,
        unresolvedOperation,
        observation,
        errorMessage,
        blocked,
        canSubmit,
        canClose,
        canRetryReconciliation,
        pendingShipmentIds,
      } = controller;
      epochViews.push({
        isOpen,
        shipment,
        selectedCustomer,
        confirmation,
        completion,
        unresolvedOperation,
        observation,
        errorMessage,
        blocked,
        canSubmit,
        canClose,
        canRetryReconciliation,
        pendingShipmentIds,
      });
    }
    latest = controller;
    refreshEpoch = () => setEpochRender((value) => value + 1);
    const result = controller.completion;
    if (result) {
      const key = `${result.workspaceEpoch}:${result.operationId}`;
      if (!consumed.has(key)) {
        consumed.add(key);
        completions.push(result);
      }
    }
  });
  return controller.isOpen && controller.shipment ? (
    <CustomerAssignmentModal
      shipment={controller.shipment}
      selectedCustomer={controller.selectedCustomer}
      confirmation={controller.confirmation}
      busy={controller.busy}
      blocked={controller.blocked}
      errorMessage={controller.errorMessage}
      onClose={controller.closeSession}
      onSubmit={controller.submit}
      onConfirmationChange={controller.setConfirmation}
      picker={<span>Controlled test picker</span>}
    />
  ) : null;
}

function App() {
  const [mounted, setMounted] = useState(true);
  useLayoutEffect(() => {
    toggleOwner = () => setMounted((value) => !value);
  }, []);
  return <ToastProvider>{mounted && <ControllerHarness />}</ToastProvider>;
}

const root = document.getElementById("fixture-root");
if (!root) throw Error("Missing assignment fixture root");
const testWindow = window as Window & {
  assignmentFixture?: typeof fixture;
  IS_REACT_ACT_ENVIRONMENT?: boolean;
};
testWindow.IS_REACT_ACT_ENVIRONMENT = !httpMode;
const render = () =>
  createRoot(root).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
if (httpMode) {
  flushSync(render);
  testWindow.assignmentFixture = fixture;
} else {
  void act(async () => render()).then(() => {
    testWindow.assignmentFixture = fixture;
  });
}
