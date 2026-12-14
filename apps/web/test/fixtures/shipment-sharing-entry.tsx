// Deterministic local fixture. Production routes do not import this module.
import { StrictMode, useState } from "react";
import { createRoot } from "react-dom/client";
import { Button, ToastProvider } from "@nexora/ui";
import { RetailPackageListPage } from "../../features/retail-packages/RetailPackageListPage.tsx";
import { toRetailRow } from "../../features/retail-packages/row.ts";
import type {
  ShipmentDetail,
  ShipmentCustomerAssignment,
} from "../../features/retail-packages/types.ts";
import type { Summary } from "../../features/customers/types.ts";
import { BulkShipmentShareDialog } from "../../features/shipment-sharing/BulkShipmentShareDialog.tsx";
import type { IssueShare } from "../../features/shipment-sharing/ShareResults.tsx";
import type { LoadSharePreview } from "../../features/shipment-sharing/SharePreview.tsx";
import {
  createShareDraft,
  matchesShareShipment,
  shareSearchKey,
  type ShareLinkMetadata,
  type ShareSource,
  type ShareShipment,
} from "../../features/shipment-sharing/share-draft.ts";
import { createRetailFixtureApi, FIXTURE_DETAILS } from "./retail-packages.ts";
import { startNewWorkspaceSession } from "../../lib/api/workspace-auth.ts";
import "../../styles/globals.css";

const id = (value: number) =>
  `00000000-0000-4000-8000-${String(value).padStart(12, "0")}`;
const now = Date.parse("2026-12-12T11:45:00Z");
const ownerId = id(5000);
const base = FIXTURE_DETAILS[0];
const fixtureStages = [
  "TO_ORIGIN_WAREHOUSE",
  "AT_ORIGIN_WAREHOUSE",
  "TO_DEST_WAREHOUSE",
  "AT_DEST_WAREHOUSE",
  "DELIVERED",
] as const satisfies ReadonlyArray<ShipmentDetail["logisticsStage"]>;
const customers: Summary[] = (
  [
    [125, "Nguyễn Thị Lan", "0988123456"],
    [
      138,
      "Công ty TNHH Thương mại Xuất nhập khẩu Thiết bị Gia dụng Đông Dương",
      "0909554321",
    ],
    [127, "Lê Thu Hương", "0988888803"],
    [137, "Nguyễn Thị Lan", "0988888804"],
    [126, "Trần Hoàng Long", "0988888805"],
  ] as const
).map(([n, name, phone]) => ({
  id: id(n),
  code: `KH${String(n).padStart(6, "0")}`,
  name,
  phone,
  status: "ACTIVE",
  statusLabel: "Đang hoạt động",
  email: null,
  note: null,
  createdAt: base.createdAt,
  updatedAt: base.updatedAt,
}));
const customerAt = (index: number | null) =>
  index === null ? null : customers[index];
const linkedInitial = [0, 0, 1, 2, 3, 4, null, null, null, null];
const tracking = [
  "NXR8819201",
  "HGB9920192",
  "UNI84920312",
  "YT33389923",
  "JT77401165",
  "UNI84921110",
  "SF294810293",
  "JT77381920",
  "UNI84920114",
  "UNI84920155",
];
const products = [
  "Robot hút bụi lau nhà tự động giặt giẻ Ecovacs",
  "Thùng mô hình lắp ráp Gundam",
  "Áo len cardigan nữ dệt kim cổ tròn",
  "Nồi chiên không dầu",
  "Ghế công thái học",
  "Bộ hộp đựng thực phẩm",
  "Áo khoác phao nữ lông vũ phong cách Hàn Quốc",
  "Giày thể thao sneaker nam đế khí êm ái",
  "Bộ đèn bàn học chống cận cảm ứng LED",
  "Bàn phím cơ không dây 75% keycap PBT hotswap",
];

function fixtureRow(
  index: number,
  customer: Summary | null,
  trackingCode: string,
  productName: string,
): ShipmentDetail {
  return {
    ...structuredClone(base),
    id: id(6000 + index),
    trackingCode,
    logisticsStage: fixtureStages[index % fixtureStages.length],
    itemSummary: { ...base.itemSummary, firstName: productName },
    items: base.items.map((item, index) =>
      index === 0 ? { ...item, name: productName } : item,
    ),
    customerId: customer?.id ?? null,
    customer: customer
      ? {
          id: customer.id,
          name: customer.name,
          code: customer.code,
          status: customer.status,
        }
      : null,
    createdAt: new Date(now - index * 60_000).toISOString(),
  };
}

const original = linkedInitial.map((index, row) =>
  fixtureRow(
    row + (row >= 8 ? 2 : 0),
    customerAt(index),
    tracking[row],
    products[row],
  ),
);
const initialIds = original.map(({ id: rowId }) => rowId);
const extras = [23, 14, 11, 2, 7].flatMap((count, index) =>
  Array.from({ length: count }, (_, row) => {
    const n = 100 + index * 50 + row;
    return fixtureRow(
      n,
      customers[index],
      `NXR88${String(n).padStart(4, "0")}`,
      index === 0 && row === 0
        ? "Áo sơ mi lụa công sở tay dài dáng suông cao cấp"
        : `Sản phẩm đang vận chuyển ${n}`,
    );
  }),
);
const table = [
  ...original,
  fixtureRow(8, null, "NEXORA-FIXTURE-1", "Kiện ngoài lựa chọn"),
  fixtureRow(9, null, "NEXORA-FIXTURE-2", "Kiện ngoài lựa chọn"),
  ...extras,
];
const postCalls: ShipmentCustomerAssignment[] = [];
const issueCalls: string[][] = [];
const previewCalls: object[] = [];
const links: ShareLinkMetadata[] = [
  { customer: 0, scope: "all_customer", days: 12 },
  { customer: 1, scope: "selected", days: 12 },
  { customer: 3, scope: "selected", days: 2 },
  { customer: 3, scope: "all_customer", days: 3 },
].map((entry, index) => ({
  id: id(7100 + index),
  ownerId,
  customerId: customers[entry.customer].id,
  scope: entry.scope === "selected" ? "selected" : "all_customer",
  fixedIds: original
    .filter((row) => row.customerId === customers[entry.customer].id)
    .map((row) => row.id),
  visibility: createShareDraft().visibility,
  status: "active",
  expiresAt: now + entry.days * 86_400_000,
}));

function project(detail: ShipmentDetail): ShareShipment {
  const row = toRetailRow(detail);
  return {
    id: row.id,
    customerId: row.customerId,
    trackingCode: row.trackingCode,
    productName: row.productName,
    itemNames: detail.items.map(({ name }) => name),
    status: row.statusText,
    stage: row.status,
    packageCount: `${row.packageCount} kiện`,
    weightKg: `${row.weightKg} kg`,
  };
}

function source(selectedIds: readonly string[]): ShareSource {
  return {
    ownerId,
    selected: table.filter((row) => selectedIds.includes(row.id)).map(project),
    groups: customers.map((customer) => {
      const eligible = table.filter((row) => row.customerId === customer.id);
      return {
        id: customer.id,
        name: customer.name,
        code: customer.code,
        phone: customer.phone,
        eligibleCount: eligible.length,
      };
    }),
    links,
  };
}

const createPreview =
  (shipments: readonly ShipmentDetail[]): LoadSharePreview =>
  async (request, signal) => {
    signal.throwIfAborted();
    previewCalls.push(request);
    const { customerId, query, page, pageSize } = request;
    const rows = shipments
      .filter((row) => row.customerId === customerId)
      .map(project)
      .filter((row) => matchesShareShipment(row, query));
    return {
      rows: rows.slice((page - 1) * pageSize, page * pageSize),
      total: rows.length,
    };
  };

const createGroupSearch =
  (shipments: readonly ShipmentDetail[]) =>
  async (ids: readonly string[], query: string, signal: AbortSignal) => {
    signal.throwIfAborted();
    const target = new Set(ids);
    return new Set(
      shipments
        .filter((row) => row.customerId && target.has(row.customerId))
        .map(project)
        .filter((row) => matchesShareShipment(row, query))
        .flatMap((row) => (row.customerId ? [row.customerId] : [])),
    );
  };

const preview = createPreview(table);
const searchGroups = createGroupSearch(table);

const customerFixtures = Array.from(
  { length: 10 },
  (_, index) =>
    customers[index] ?? {
      ...customers[index % customers.length],
      id: id(500 + index),
      code: `KH00050${index}`,
    },
);
const fixtureParams = new URLSearchParams(location.search);
const checkoutPreviewThresholds =
  fixtureParams.get("fixturePreview") === "thresholds";
const customerCounts = checkoutPreviewThresholds
  ? [0, 1, 5, 6, 4, 4, 0, 0, 0, 0]
  : [12, 10, 9, 8, 4, 4, 0, 0, 0, 0];
const selectionSize = Number(fixtureParams.get("fixtureCustomerCount")) || 10;
const customerFixtureSelection = customerFixtures.slice(0, selectionSize);
const customerRows = customerFixtures.flatMap((customer, index) =>
  Array.from({ length: customerCounts[index] }, (_, position) =>
    fixtureRow(
      1000 + index * 30 + position,
      customer,
      `CUSTOMER${index}-${position + 1}`,
      products[position % products.length],
    ),
  ),
);
const customerSource: ShareSource = {
  ownerId,
  selected: [],
  links,
  groups: customerFixtures.map(({ id, name, code, phone }, index) => ({
    id,
    name,
    code,
    phone,
    eligibleCount:
      checkoutPreviewThresholds && index === 4 ? null : customerCounts[index],
  })),
};
const customerPreview = createPreview(customerRows);
const customerSearchGroups = createGroupSearch(customerRows);

const deferCountObservation =
  fixtureParams.get("fixturePreview") === "revision";
const countObservationCalls: {
  signal: AbortSignal;
  complete: () => void;
}[] = [];
const revisedCustomerSource: ShareSource = {
  ...customerSource,
  groups: customerSource.groups.map((group, index) =>
    index === 0 ? { ...group, eligibleCount: 12 } : group,
  ),
};
const customerRevisionPreview: LoadSharePreview = async (request, signal) => {
  const page = await customerPreview(request, signal);
  const total = countObservationCalls.length === 0 ? 11 : 13;
  // Let the stale result arrive after cancellation to verify the publication fence.
  return new Promise((resolve) => {
    countObservationCalls.push({
      signal,
      complete: () => resolve({ ...page, total }),
    });
  });
};

const deferSearch = fixtureParams.get("fixtureSearch") === "race";
const groupSearchCalls: {
  signal: AbortSignal;
  complete: (customerIndex: number) => void;
}[] = [];
const deferredCustomerSearch: typeof customerSearchGroups = (
  _ids,
  _query,
  signal,
) =>
  new Promise((resolve) => {
    groupSearchCalls.push({
      signal,
      complete: (customerIndex) =>
        resolve(new Set([customerFixtures[customerIndex].id])),
    });
  });
const previewSearchCalls: {
  signal: AbortSignal;
  complete: (trackingCode: string) => void;
}[] = [];
const deferredCustomerPreview: LoadSharePreview = (request, signal) => {
  if (!request.query) return customerPreview(request, signal);
  const shipment = customerRows.find(
    (row) => row.customerId === request.customerId,
  )!;
  return new Promise((resolve) => {
    previewSearchCalls.push({
      signal,
      complete: (trackingCode) =>
        resolve({
          rows: [{ ...project(shipment), trackingCode }],
          total: 1,
        }),
    });
  });
};
const deferRetailConflict = location.hash === "#retail-count-conflict";
const retailConflictPreview: LoadSharePreview = (_request, signal) =>
  new Promise((resolve) => {
    countObservationCalls.push({
      signal,
      complete: () => resolve({ total: 0, rows: [] }),
    });
  });

function CustomerSharingFixture() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <h1 tabIndex={-1} id="sharing-fixture-customer-heading">
        Khách hàng
      </h1>
      <Button data-share-fixture-launch onClick={() => setOpen(true)}>
        Chia sẻ ({customerFixtureSelection.length})
      </Button>
      {open && (
        <BulkShipmentShareDialog
          entry={{
            mode: "customers",
            customerIds: customerFixtureSelection.map(({ id }) => id),
          }}
          initialSource={customerSource}
          refreshSource={async () =>
            deferCountObservation ? revisedCustomerSource : customerSource
          }
          loadPreview={
            deferSearch
              ? deferredCustomerPreview
              : deferCountObservation
                ? customerRevisionPreview
                : customerPreview
          }
          searchGroups={
            deferSearch ? deferredCustomerSearch : customerSearchGroups
          }
          issue={issue}
          clock={() => now}
          onClose={() => setOpen(false)}
          returnFocus={() =>
            document.getElementById("sharing-fixture-customer-heading")
          }
        />
      )}
    </>
  );
}

let refreshLinkage = false;
const refresh = async (ids: readonly string[], signal: AbortSignal) => {
  signal.throwIfAborted();
  const current = source(ids);
  if (!refreshLinkage) return current;
  return {
    ...current,
    selected: current.selected.map((row) => ({
      ...row,
      customerId: current.groups[1].id,
    })),
  };
};

const issue: IssueShare = async (command) => {
  issueCalls.push(command.items.map((item) => item.customerId));
  return command.items.map(({ customerId, reuseLinkId }, index) => {
    if (issueCalls.length === 1 && index === 3)
      return { customerId, outcome: "failed" };
    if (issueCalls.length === 1 && index === 4)
      return { customerId, outcome: "uncertain" };
    const previous = links.find(
      (link) => link.id === reuseLinkId && link.customerId === customerId,
    );
    return {
      customerId,
      outcome: previous ? "reused" : "created",
      // Reserved test origin. No public resource is created or served.
      url: `https://sharing-fixture.example.test/${customerId}`,
      expiresAt: previous?.expiresAt ?? command.expiresAt,
    };
  });
};

const nativeFetch = window.fetch.bind(window);
window.fetch = async (input, init) => {
  const request = new Request(input, init);
  const url = new URL(request.url);
  if (url.origin !== location.origin) return nativeFetch(input, init);
  if (url.pathname === "/api/customers" && request.method === "GET") {
    const page = Number(url.searchParams.get("page") ?? 1);
    const pageSize = Number(url.searchParams.get("pageSize") ?? 20);
    const query = shareSearchKey(url.searchParams.get("q") ?? "");
    const matches = customers.filter((customer) =>
      shareSearchKey(
        `${customer.name} ${customer.code} ${customer.phone}`,
      ).includes(query),
    );
    return Response.json({
      customers: matches.slice((page - 1) * pageSize, page * pageSize),
      pagination: {
        page,
        pageSize,
        total: matches.length,
        totalPages: Math.ceil(matches.length / pageSize),
      },
    });
  }
  if (
    url.pathname === "/api/shipments/customer-assignment" &&
    request.method === "POST"
  ) {
    const command = (await request.json()) as ShipmentCustomerAssignment;
    postCalls.push(command);
    const target = customers.find(
      (customer) => customer.id === command.customerId,
    );
    const rows = command.shipments.map(({ id }) =>
      table.find((row) => row.id === id),
    );
    if (
      !target ||
      rows.some((row) => !row || row.customerId) ||
      command.confirmReassignment ||
      command.shipments.some(
        ({ expectedCustomerId }) => expectedCustomerId !== null,
      )
    ) {
      return Response.json(
        { code: "SHIPMENT_CUSTOMER_ASSIGNMENT_CONFLICT" },
        { status: 409 },
      );
    }
    const customer = {
      id: target.id,
      code: target.code,
      name: target.name,
      status: target.status,
    };
    for (const row of rows) {
      if (row) Object.assign(row, { customerId: target.id, customer });
    }
    return Response.json({
      requestedCount: rows.length,
      assignedCount: rows.length,
      reassignedCount: 0,
      unchangedCount: 0,
      updatedCount: rows.length,
      customer,
      results: rows.map((row) => ({ shipmentId: row?.id, action: "ASSIGNED" })),
    });
  }
  const detail =
    request.method === "GET" &&
    table.find((row) => url.pathname === `/api/shipments/${row.id}`);
  if (detail) return Response.json({ shipment: detail });
  return nativeFetch(input, init);
};

const testDeadline = location.hash === "#preparation-deadline";
const deferPreparation = testDeadline || location.hash === "#defer-preparation";
let fireDeadline: (() => void) | undefined;
if (testDeadline) {
  const setTimer = window.setTimeout.bind(window);
  Object.defineProperty(window, "setTimeout", {
    value: (handler: TimerHandler, timeout?: number, ...args: unknown[]) => {
      if (timeout === 20_000 && typeof handler === "function")
        fireDeadline = () => handler(...args);
      return setTimer(handler, timeout, ...args);
    },
  });
}
const preparationCalls: {
  ids: readonly string[];
  signal: AbortSignal;
  complete: (failure?: boolean) => void;
}[] = [];
function prepareFixtureSource(ids: readonly string[], signal: AbortSignal) {
  if (!deferPreparation) return Promise.resolve(source(ids));
  // Deliberately allow late settlement after abort to exercise the consumer fence.
  return new Promise<ShareSource>((resolve, reject) => {
    preparationCalls.push({
      ids,
      signal,
      complete: (failure) =>
        failure
          ? reject(new Error("Fixture read failed"))
          : resolve(source(ids)),
    });
  });
}
Object.assign(window, {
  __sharingFixture: {
    initialIds,
    postCalls,
    issueCalls,
    previewCalls,
    countObservationCalls,
    groupSearchCalls,
    previewSearchCalls,
    preparationCalls,
    changeRefreshLinkage: () => {
      refreshLinkage = true;
    },
    fireDeadline: () => fireDeadline?.(),
    startNewWorkspaceSession,
  },
});
const search = location.search;
const api = createRetailFixtureApi(table);
createRoot(document.querySelector("#fixture-root")!).render(
  <StrictMode>
    <ToastProvider>
      {new URLSearchParams(search).get("fixtureEntry") === "customers" ? (
        <CustomerSharingFixture />
      ) : (
        <RetailPackageListPage
          api={api}
          initialSearch={search}
          prepareShareSource={prepareFixtureSource}
          renderShareSession={({
            entry,
            source: prepared,
            trigger,
            onClose,
            onAssignmentsSettled,
          }) => (
            <BulkShipmentShareDialog
              entry={entry}
              initialSource={prepared}
              originatingTrigger={trigger}
              returnFocus={() =>
                document.getElementById("retail-packages-heading")
              }
              refreshSource={refresh}
              loadPreview={
                deferRetailConflict ? retailConflictPreview : preview
              }
              searchGroups={searchGroups}
              issue={issue}
              clock={() => now}
              onClose={onClose}
              onAssignmentsSettled={onAssignmentsSettled}
            />
          )}
        />
      )}
    </ToastProvider>
  </StrictMode>,
);
