// Actual-component synthetic GET adapter; never imported by production.
import { Profiler, StrictMode, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  getCurrentSessionEpoch,
  startNewWorkspaceSession,
} from "../../lib/api/workspace-auth.ts";
import {
  readShipmentCustomerAssignment,
  readShipmentPage,
} from "../../features/retail-packages/response.ts";
import { ShipmentApiError } from "../../features/retail-packages/errors.ts";
import { ToastProvider } from "@nexora/ui";
import { RetailPackageListPage } from "../../features/retail-packages/RetailPackageListPage.tsx";
import {
  createRetailFixtureApi,
  FIXTURE_DETAILS,
  REFERENCE_DETAILS,
} from "./retail-packages.ts";
import "../../styles/globals.css";
const params = new URLSearchParams(location.search),
  mode = params.get("fixtureMode") ?? "ready";
params.delete("fixtureMode");
const search = params.toString();
history.replaceState(
  null,
  "",
  location.pathname + (search ? "?" + search : ""),
);
const ASSIGNMENT_CUSTOMERS = {
  "00000000-0000-4000-8000-000000000125": {
    id: "00000000-0000-4000-8000-000000000125",
    code: "KH000125",
    name: "Nguyễn Thị Lan",
    status: "ACTIVE" as const,
  },
  "00000000-0000-4000-8000-000000000126": {
    id: "00000000-0000-4000-8000-000000000126",
    code: "KH000126",
    name: "Trần Hoàng Long",
    status: "ACTIVE" as const,
  },
  "00000000-0000-4000-8000-000000000127": {
    id: "00000000-0000-4000-8000-000000000127",
    code: "KH000127",
    name: "Phạm Minh Anh",
    status: "ACTIVE" as const,
  },
};
// Mutable synthetic population exists only in the explicitly selected review fixture.
const reviewDetails = Array.from(
  { length: mode === "selection-scale" ? 1000 : 100 },
  (_, i) => ({
    ...structuredClone(FIXTURE_DETAILS[0]),
    id: `10000000-0000-4000-8000-${String(i + 1).padStart(12, "0")}`,
    logisticsStage: "AT_ORIGIN_WAREHOUSE" as const,
    trackingCode: `REFRESH-${String(mode === "selection" && i === 94 ? 100 : i + 1).padStart(3, "0")}`,
  }),
);
const population = [...reviewDetails];
const assignmentDetails = structuredClone(FIXTURE_DETAILS);
assignmentDetails[0]!.customerId = null;
assignmentDetails[0]!.customer = null;
assignmentDetails[1]!.customerId = "00000000-0000-4000-8000-000000000125";
assignmentDetails[1]!.customer =
  ASSIGNMENT_CUSTOMERS["00000000-0000-4000-8000-000000000125"];
let failure: boolean | "transport" | "denied" | "malformed" | "timeout" | 503 =
  false;
let nextAssignmentOutcome = "ok";
let nextGetOutcome = "ok";
let holdAssignment = false;
let releaseAssignmentFn: (() => void) | null = null;
let corruptRows = false;
let bumpEpochRender: (() => void) | null = null;
let replaceFixtureApi: (() => void) | null = null;
const events: { method: string; query?: unknown; aborted?: boolean }[] = [];
const assignmentCalls: unknown[] = [];
let assignmentSettlements = 0;
let held = mode === "held";
const releases = new Set<() => void>();
const assignmentToast = '[data-toast-id^="shipment-assignment-"]';
const receiptTrace: ({ step: string; epoch: number } & Record<
  string,
  unknown
>)[] = [];
let receiptCase: "control" | "epoch" | "changed-linkage" | null = null;
let watchedShipment: string | undefined;
let reconciledCode: string | undefined;
let reachedReceiptCommit = false;
let failedReceiptRefresh = false;
let toastObserver: MutationObserver | undefined;
let scheduleReplacementCheckpoint: (() => void) | undefined;

function trace(step: string, details: Record<string, unknown> = {}) {
  receiptTrace.push({ step, epoch: getCurrentSessionEpoch(), ...details });
}

function recordToasts(records: MutationRecord[]) {
  for (const record of records) {
    for (const node of record.addedNodes) {
      if (!(node instanceof Element)) continue;
      const toasts = node.matches(assignmentToast)
        ? [node]
        : [...node.querySelectorAll(assignmentToast)];
      for (const toast of toasts) {
        trace("toast", {
          id: toast.getAttribute("data-toast-id"),
          tone: /_(info|success|error|warning)(?:__|$)/.exec(
            toast.className,
          )?.[1],
          message: toast.querySelector("[data-toast-message]")?.textContent,
        });
      }
    }
  }
}

function recordFocus(event: FocusEvent) {
  const target = event.target;
  if (!(target instanceof HTMLElement)) return;
  trace("focus", {
    id: target.id,
    row: target.closest("tr")?.dataset.packageId,
    inDialog: Boolean(target.closest("dialog[open]")),
  });
}

function observeReceiptCommit() {
  if (!receiptCase || !reconciledCode || reachedReceiptCommit) return;
  const modal = document.querySelector(
    'dialog[open] [data-assignment-busy="false"]',
  );
  const summary = modal?.querySelector("dl")?.textContent;
  if (
    !summary?.includes(reconciledCode) ||
    modal?.querySelector("input[type=checkbox]")
  )
    return;
  reachedReceiptCommit = true;
  recordToasts(toastObserver?.takeRecords() ?? []);
  trace("reconciled-editor-commit", {
    customerCode: reconciledCode,
    toastIds: [...document.querySelectorAll(assignmentToast)].map((toast) =>
      toast.getAttribute("data-toast-id"),
    ),
  });
  if (receiptCase === "epoch") {
    startNewWorkspaceSession();
    trace("replace-epoch");
    scheduleReplacementCheckpoint?.();
  }
}

function ReceiptReplacementCheckpoint() {
  const [scheduled, setScheduled] = useState(false);
  scheduleReplacementCheckpoint = () => setScheduled(true);
  useEffect(() => {
    if (!scheduled) return;
    // This sibling's update lets React flush the old page's passive work
    // before the host schedules the new epoch render for that page.
    trace("render-replacement", {
      oldEditorOpen: Boolean(document.querySelector("dialog[open]")),
    });
    bumpEpochRender?.();
  }, [scheduled]);
  return null;
}

Object.assign(window, {
  __retailFixture: {
    events,
    assignmentCalls,
    get assignmentSettlements() {
      return assignmentSettlements;
    },
    receiptTrace,
    noteReplacementEditorIntent: () => trace("open-replacement-editor"),
    armReceiptProbe: (scenario: NonNullable<typeof receiptCase>) => {
      if (mode !== "assignment" || receiptCase)
        throw Error("Expected fresh assignment fixture");
      receiptCase = scenario;
      toastObserver = new MutationObserver(recordToasts);
      toastObserver.observe(document.body, { childList: true, subtree: true });
      document.addEventListener("focusin", recordFocus);
    },
    finishReceiptProbe: () => {
      recordToasts(toastObserver?.takeRecords() ?? []);
      toastObserver?.disconnect();
      document.removeEventListener("focusin", recordFocus);
      return receiptTrace;
    },
    mode,
    replaceCount: (count: number) => {
      population.splice(0, population.length, ...reviewDetails.slice(0, count));
    },
    fail: (
      value: boolean | "transport" | "denied" | "malformed" | "timeout" | 503,
    ) => {
      failure = value;
    },
    hold: () => {
      held = true;
    },
    release: () => {
      held = false;
      for (const release of releases) release();
      releases.clear();
    },
    setNextAssignmentOutcome: (outcome: string) => {
      nextAssignmentOutcome = outcome;
    },
    setNextGetOutcome: (outcome: string) => {
      nextGetOutcome = outcome;
    },
    setHoldAssignment: (value: boolean) => {
      holdAssignment = value;
    },
    releaseAssignment: () => {
      holdAssignment = false;
      const fn = releaseAssignmentFn;
      releaseAssignmentFn = null;
      fn?.();
    },
    setCorruptRows: (value: boolean) => {
      corruptRows = value;
    },
    replaceApi: () => replaceFixtureApi?.(),
    bumpWorkspaceEpoch: () => {
      startNewWorkspaceSession();
      bumpEpochRender?.();
    },
  },
});
const customerDetails = FIXTURE_DETAILS.slice(0, 3).map((shipment, index) => {
  if (index === 2)
    return {
      ...shipment,
      trackingCode: "LONG-" + "1234567890".repeat(12),
      provider:
        "Hãng kiểm thử có tên đầy đủ dài để kiểm tra tooltip của cột vận chuyển",
    };

  const id = `10000000-0000-4000-8000-00000000010${index}`;
  return {
    ...shipment,
    trackingCode:
      index === 1
        ? "WAREHOUSE-EXTERNAL-" + shipment.trackingCode
        : shipment.trackingCode,
    customerId: id,
    customer: {
      id,
      code: `KH00000${index + 1}`,
      name: "Khách hàng tổng hợp có tên dài để kiểm tra chiều rộng cột và dấu ba chấm",
      status: "ACTIVE" as const,
    },
  };
});
const fixtureApi = createRetailFixtureApi(
  location.pathname === "/reference-sample"
    ? REFERENCE_DETAILS
    : mode === "customer"
      ? customerDetails
      : mode === "refresh" || mode === "selection" || mode === "selection-scale"
        ? population
        : mode === "assignment"
          ? assignmentDetails
          : FIXTURE_DETAILS,
  mode === "held" ? "ready" : mode,
  events,
);
const api = {
  ...fixtureApi,
  list: async (...args: Parameters<typeof fixtureApi.list>) => {
    const epoch = getCurrentSessionEpoch();
    if (receiptCase) trace("list-start", { query: args[0] });
    const response = await fixtureApi.list(...args);
    if (receiptCase === "changed-linkage" && !failedReceiptRefresh) {
      failedReceiptRefresh = true;
      trace("list-failure", { epoch });
      throw new ShipmentApiError(500, { code: "INTERNAL_ERROR" });
    }
    if (receiptCase)
      trace("list-result", {
        epoch,
        customerId: response.shipments.find((row) => row.id === watchedShipment)
          ?.customerId,
      });
    if (held) await new Promise<void>((resolve) => releases.add(resolve));
    if (failure === "timeout")
      throw new DOMException("Synthetic timeout", "TimeoutError");
    if (failure === 503) throw new ShipmentApiError(503, {});
    if (failure === "transport") throw new TypeError("CONTROLLED_TRANSPORT");
    if (failure === "denied")
      throw new ShipmentApiError(403, { code: "FORBIDDEN" });
    if (failure === "malformed") return readShipmentPage({ bad: true });
    if (failure) throw new ShipmentApiError(500, { code: "INTERNAL_ERROR" });
    if (mode === "assignment" && corruptRows) {
      return {
        ...response,
        shipments: response.shipments.map((shipment, idx) => {
          if (idx === 2) {
            return {
              ...shipment,
              customerId: "00000000-0000-4000-8000-000000000125",
              customer: null,
            };
          }
          if (idx === 3) {
            return {
              ...shipment,
              customerId: "00000000-0000-4000-8000-000000000125",
              customer:
                ASSIGNMENT_CUSTOMERS["00000000-0000-4000-8000-000000000126"],
            };
          }
          if (idx === 4) {
            return {
              ...shipment,
              customerId: null,
              customer:
                ASSIGNMENT_CUSTOMERS["00000000-0000-4000-8000-000000000125"],
            };
          }
          return shipment;
        }),
      };
    }
    return response;
  },
  get: async (...args: Parameters<typeof fixtureApi.get>) => {
    if (mode === "assignment") {
      const outcome = nextGetOutcome;
      nextGetOutcome = "ok";
      if (outcome === "404")
        throw new ShipmentApiError(404, { code: "NOT_FOUND" });
      if (outcome === "403")
        throw new ShipmentApiError(403, { code: "FORBIDDEN" });
      if (outcome === "401")
        throw new ShipmentApiError(401, { code: "UNAUTHORIZED" });
      if (outcome === "500")
        throw new ShipmentApiError(500, { code: "INTERNAL_ERROR" });
    }
    if (
      receiptCase &&
      args[0] === watchedShipment &&
      receiptCase === "changed-linkage" &&
      !reconciledCode
    ) {
      const detail = assignmentDetails.find(
        (row) => row.id === watchedShipment,
      )!;
      const third =
        ASSIGNMENT_CUSTOMERS["00000000-0000-4000-8000-000000000127"];
      detail.customerId = third.id;
      detail.customer = third;
      trace("linkage-changed", { shipmentId: detail.id, customerId: third.id });
    }
    const detail = await fixtureApi.get(...args);
    if (receiptCase) {
      if (args[0] === watchedShipment) reconciledCode = detail.customer?.code;
      trace("detail-result", {
        shipmentId: detail.id,
        customerId: detail.customerId,
      });
    }
    return detail;
  },
  assignCustomer: async (
    body: Parameters<typeof fixtureApi.assignCustomer>[0],
  ) => {
    if (mode !== "assignment") return fixtureApi.assignCustomer(body);
    assignmentCalls.push(structuredClone(body));
    if (holdAssignment) {
      await new Promise<void>((resolve) => {
        releaseAssignmentFn = resolve;
      });
    }
    const outcome = nextAssignmentOutcome;
    nextAssignmentOutcome = "ok";
    const entry = body.shipments[0]!;
    const detail = assignmentDetails.find((item) => item.id === entry.id);
    const target =
      ASSIGNMENT_CUSTOMERS[
        body.customerId as keyof typeof ASSIGNMENT_CUSTOMERS
      ];
    if (outcome === "unauthorized-401") {
      throw new ShipmentApiError(401, { code: "UNAUTHORIZED" });
    }
    if (outcome === "forbidden-403") {
      throw new ShipmentApiError(403, { code: "FORBIDDEN" });
    }
    if (outcome === "conflict-reassigned-to-b") {
      if (detail) {
        detail.customerId = "00000000-0000-4000-8000-000000000126";
        detail.customer =
          ASSIGNMENT_CUSTOMERS["00000000-0000-4000-8000-000000000126"];
      }
      throw new ShipmentApiError(409, {
        code: "SHIPMENT_CUSTOMER_ASSIGNMENT_CONFLICT",
      });
    }
    if (outcome === "network-unknown-applied") {
      if (detail && target) {
        detail.customerId = target.id;
        detail.customer = target;
      }
      throw new TypeError("SYNTHETIC_POST_UNKNOWN");
    }
    if (!detail || !target) {
      throw new ShipmentApiError(404, { code: "NOT_FOUND" });
    }
    const previousId = detail.customerId;
    detail.customerId = target.id;
    detail.customer = target;
    const action =
      previousId === null
        ? "ASSIGNED"
        : previousId === target.id
          ? "UNCHANGED"
          : "REASSIGNED";
    const result = readShipmentCustomerAssignment(
      {
        customer: target,
        requestedCount: 1,
        assignedCount: action === "ASSIGNED" ? 1 : 0,
        reassignedCount: action === "REASSIGNED" ? 1 : 0,
        unchangedCount: action === "UNCHANGED" ? 1 : 0,
        updatedCount: 1,
        results: [{ shipmentId: detail.id, action }],
      },
      body,
    );
    if (receiptCase) {
      watchedShipment = detail.id;
      trace("assignment-result", {
        shipmentId: detail.id,
        customerId: result.customer.id,
        action: result.results[0]?.action,
      });
    }
    assignmentSettlements += 1;
    return result;
  },
};

function FixtureHost() {
  const [epochTick, setEpochTick] = useState(0);
  const [activeApi, setActiveApi] = useState(api);
  replaceFixtureApi = () => setActiveApi((current) => ({ ...current }));
  bumpEpochRender = () => setEpochTick((n) => n + 1);
  useEffect(() => {
    if (receiptCase === "epoch" && epochTick > 0) trace("workspace-effects");
  }, [epochTick]);
  const page = (
    <RetailPackageListPage api={activeApi} initialSearch={"?" + search} />
  );
  return (
    <ToastProvider>
      <div
        data-retail-fixture
        data-fixture-mode={mode}
        data-fixture-epoch-tick={epochTick}
      >
        <p>Môi trường kiểm thử cô lập — dữ liệu tổng hợp, không lưu.</p>
        {mode === "assignment" ? (
          <Profiler id="retail-assignment" onRender={observeReceiptCommit}>
            {page}
          </Profiler>
        ) : (
          page
        )}
        {mode === "assignment" && <ReceiptReplacementCheckpoint />}
      </div>
    </ToastProvider>
  );
}

const tree =
  mode === "assignment" ? (
    <StrictMode>
      <FixtureHost />
    </StrictMode>
  ) : (
    <FixtureHost />
  );
createRoot(document.getElementById("fixture-root")!).render(tree);
