// Isolated actual-component fixture for NEXORA-080 Task 01 acceptance; never imported in production routes.
import { useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { CustomerStatus } from "@nexora/shared";
import {
  Button,
  SearchableCombobox,
  type ComboboxOptionState,
  type ComboboxPagination,
  type SearchableComboboxStatus,
} from "@nexora/ui";
import "../../styles/globals.css";
import {
  CustomerAssignmentModal,
  type AssignmentCustomerSummary,
  type CustomerAssignmentShipment,
} from "../../features/retail-packages/CustomerAssignmentModal";
import { PackageDetailDrawer } from "../../features/retail-packages/PackageDetailDrawer";
import {
  createRetailFixtureApi,
  REFERENCE_DETAILS,
} from "./retail-packages.ts";
import styles from "./customer-assignment-modal-entry.module.css";

interface FixtureCustomer extends AssignmentCustomerSummary {
  phone: string;
}

const FIXTURE_CUSTOMERS: FixtureCustomer[] = [
  {
    id: "cust-001",
    code: "KH000125",
    name: "Nguyễn Thị Lan",
    phone: "0988 123 456",
    status: CustomerStatus.ACTIVE,
  },
  {
    id: "cust-002",
    code: "KH000126",
    name: "Trần Hoàng Long",
    phone: "0903 456 789",
    status: CustomerStatus.ACTIVE,
  },
  {
    id: "cust-003",
    code: "KH000127",
    name: "Lê Thu Hương",
    phone: "0977 889 900",
    status: CustomerStatus.ACTIVE,
  },
  {
    id: "cust-004",
    code: "KH000129",
    name: "Vũ Thị Ngọc Ánh",
    phone: "0934 567 890",
    status: CustomerStatus.ACTIVE,
  },
  {
    id: "cust-005",
    code: "KH000130",
    name: "Đặng Tuấn Anh",
    phone: "0945 678 123",
    status: CustomerStatus.ACTIVE,
  },
  {
    id: "cust-006",
    code: "KH000131",
    name: "Hoàng Kim Ngân",
    phone: "0965 432 109",
    status: CustomerStatus.ACTIVE,
  },
  {
    id: "cust-007",
    code: "KH000133",
    name: "Đỗ Thùy Trang",
    phone: "0915 888 999",
    status: CustomerStatus.ACTIVE,
  },
  {
    id: "cust-008",
    code: "KH000134",
    name: "Ngô Quốc Bảo",
    phone: "0983 456 012",
    status: CustomerStatus.ACTIVE,
  },
  {
    id: "cust-009",
    code: "KH000135",
    name: "Phan Thị Mai Ly",
    phone: "0908 776 543",
    status: CustomerStatus.ACTIVE,
  },
  {
    id: "cust-010",
    code: "KH000137",
    name: "Nguyễn Thị Lan",
    phone: "0914 667 889",
    status: CustomerStatus.ACTIVE,
  },
  {
    id: "cust-011",
    code: "KH000138",
    name: "Công ty TNHH Thương mại Xuất nhập khẩu Thiết bị Gia dụng Đông Dương",
    phone: "0909 554 321",
    status: CustomerStatus.ACTIVE,
  },
];

const UNLINKED_SHIPMENT: CustomerAssignmentShipment = {
  id: "ship-001",
  trackingCode: "SF294810293",
  carrierLabel: "Uniship",
  productName: "Áo khoác phao nữ lông vũ phong cách tối giản giữ ấm mùa đông",
  customerId: null,
  customer: null,
};

const LINKED_SHIPMENT: CustomerAssignmentShipment = {
  id: "ship-002",
  trackingCode: "SF294810293",
  carrierLabel: "Uniship",
  productName: "Áo khoác phao nữ lông vũ phong cách tối giản giữ ấm mùa đông",
  customerId: "cust-001",
  customer: {
    id: "cust-001",
    code: "KH000125",
    name: "Nguyễn Thị Lan",
    status: CustomerStatus.ACTIVE,
  },
};

const LONG_SHIPMENT: CustomerAssignmentShipment = {
  id: "ship-long",
  trackingCode: "SF-TRACKING-VERY-LONG-2026-12-05-999988887777",
  carrierLabel: "Uniship Express Logistics Corridor",
  productName:
    "Bộ sản phẩm thiết bị gia dụng thông minh đa năng nhập khẩu chính ngạch phiên bản giới hạn 2026",
  customerId: "cust-011",
  customer: {
    id: "cust-011",
    code: "KH000138",
    name: "Công ty TNHH Thương mại Xuất nhập khẩu Thiết bị Gia dụng Đông Dương",
    status: CustomerStatus.ACTIVE,
  },
};

const DETAIL_REGRESSION_API = createRetailFixtureApi(REFERENCE_DETAILS);

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].charAt(0).toUpperCase();
  return (parts[0].charAt(0) + parts[parts.length - 1].charAt(0)).toUpperCase();
}

function getCustomerLabel(item: FixtureCustomer): string {
  return `${item.name} (${item.code}) · ${item.phone}`;
}

function CustomerOption({
  item,
  state,
}: {
  item: FixtureCustomer;
  state: ComboboxOptionState;
}) {
  return (
    <div
      className={styles.optionIdentity}
      data-selected={state.selected || undefined}
      data-fixture-option={item.id}
    >
      <span className={styles.optionAvatar} aria-hidden="true">
        {getInitials(item.name)}
      </span>
      <div className={styles.optionText}>
        <div className={styles.optionName}>{item.name}</div>
        <div className={styles.optionMetadata}>
          <span className={styles.optionCode}>{item.code}</span>
          <span className={styles.metadataSeparator} aria-hidden="true">
            ·
          </span>
          <span className={styles.optionPhone}>{item.phone}</span>
        </div>
      </div>
    </div>
  );
}

function CustomerSelectedPresentation({ item }: { item: FixtureCustomer }) {
  return (
    <span className={styles.selectedIdentity} data-fixture-selected>
      <span className={styles.selectedAvatar} aria-hidden="true">
        {getInitials(item.name)}
      </span>
      <span className={styles.selectedText}>
        <span className={styles.selectedName}>{item.name}</span>{" "}
        <span className={styles.selectedCode}>({item.code})</span>
        <span className={styles.selectedMetadata}> · {item.phone}</span>
      </span>
    </span>
  );
}

function FixtureApp({ params }: { params: URLSearchParams }) {
  const scenario = params.get("scenario") ?? "assign-default";
  const launch = params.get("launch") === "1";

  const isDetailRegression = scenario === "detail-regression";
  const initialReassign =
    scenario.startsWith("reassign") || scenario === "long-content";
  const initialOpen =
    scenario === "assign-open" ||
    scenario === "assign-hover-option" ||
    scenario === "assign-keyboard-highlight" ||
    scenario === "assign-loading" ||
    scenario === "assign-empty" ||
    scenario === "assign-error";

  const initialCustomer: FixtureCustomer | null =
    scenario === "assign-selected" ||
    scenario === "assign-submitting" ||
    scenario === "assign-error-submit"
      ? FIXTURE_CUSTOMERS[0]
      : scenario === "reassign-selected" ||
          scenario === "reassign-unconfirmed" ||
          scenario === "reassign-confirmed" ||
          scenario === "reassign-submitting"
        ? FIXTURE_CUSTOMERS[1]
        : scenario === "reassign-same-customer"
          ? FIXTURE_CUSTOMERS[0]
          : null;

  const [modalOpen, setModalOpen] = useState(!launch && !isDetailRegression);
  const [detailOpen, setDetailOpen] = useState(isDetailRegression);
  const [launcherMounted, setLauncherMounted] = useState(true);
  const [reassignMode, setReassignMode] = useState(initialReassign);
  const [selectedCustomer, setSelectedCustomer] =
    useState<FixtureCustomer | null>(initialCustomer);
  const [confirmed, setConfirmed] = useState(
    scenario === "reassign-confirmed" || scenario === "reassign-submitting",
  );
  const [busy, setBusy] = useState(
    scenario === "assign-submitting" || scenario === "reassign-submitting",
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(
    scenario === "assign-error-submit"
      ? "Không thể liên kết khách hàng. Kiện hàng đã thay đổi trạng thái."
      : null,
  );
  const [pickerOpen, setPickerOpen] = useState(initialOpen);
  const [searchValue, setSearchValue] = useState(
    scenario === "assign-empty" ? "KhongTonTai" : "",
  );
  const [pickerRetryRecovered, setPickerRetryRecovered] = useState(false);
  const [submitCount, setSubmitCount] = useState(0);
  const [dismissCount, setDismissCount] = useState(0);
  const pickerInputRef = useRef<HTMLInputElement>(null);

  const shipment: CustomerAssignmentShipment = useMemo(() => {
    if (scenario === "long-content") return LONG_SHIPMENT;
    return reassignMode ? LINKED_SHIPMENT : UNLINKED_SHIPMENT;
  }, [scenario, reassignMode]);

  const filteredCustomers = useMemo(() => {
    const q = searchValue.trim().toLowerCase();
    if (!q) return FIXTURE_CUSTOMERS;
    const compactQ = q.replace(/\s+/g, "");
    return FIXTURE_CUSTOMERS.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.code.toLowerCase().includes(q) ||
        c.phone.replace(/\s+/g, "").includes(compactQ),
    );
  }, [searchValue]);

  let pickerStatus: SearchableComboboxStatus = filteredCustomers.length
    ? { kind: "ready" }
    : { kind: "empty", message: "Không tìm thấy khách hàng phù hợp" };
  if (scenario === "assign-loading") {
    pickerStatus = { kind: "loading" };
  } else if (scenario === "assign-error" && !pickerRetryRecovered) {
    pickerStatus = {
      kind: "error",
      message: "Không thể tải danh sách khách hàng",
      onRetry: () => setPickerRetryRecovered(true),
    };
  }

  const pagination: ComboboxPagination = {
    kind: "complete",
    total: FIXTURE_CUSTOMERS.length,
  };

  function openModalForScenario() {
    setModalOpen(true);
    setPickerOpen(initialOpen);
  }

  function handleDismiss() {
    setDismissCount((c) => c + 1);
    setModalOpen(false);
  }

  return (
    <main className={styles.fixturePage}>
      <h1 id="retail-packages-heading" tabIndex={-1}>
        Quản lý Kiện lẻ — Fixture Gắn khách hàng
      </h1>
      <div className={styles.fixtureToolbar}>
        {launcherMounted && (
          <Button
            id="launch-assignment-trigger"
            type="button"
            onClick={openModalForScenario}
          >
            {reassignMode ? "Thay đổi khách hàng" : "Gắn khách hàng"}
          </Button>
        )}
        <Button
          id="fixture-toggle-busy"
          type="button"
          variant="secondary"
          onClick={() => setBusy((b) => !b)}
        >
          ToggleBusy:{String(busy)}
        </Button>
        <Button
          id="fixture-toggle-reassign"
          type="button"
          variant="secondary"
          onClick={() => setReassignMode((r) => !r)}
        >
          ToggleReassign:{String(reassignMode)}
        </Button>
        <Button
          id="fixture-select-c2"
          type="button"
          variant="secondary"
          onClick={() => setSelectedCustomer(FIXTURE_CUSTOMERS[1])}
        >
          SelectKH000126
        </Button>
        <Button
          id="fixture-select-c3"
          type="button"
          variant="secondary"
          onClick={() => setSelectedCustomer(FIXTURE_CUSTOMERS[2])}
        >
          SelectKH000127
        </Button>
        <Button
          id="fixture-remove-launcher"
          type="button"
          variant="secondary"
          onClick={() => setLauncherMounted(false)}
        >
          RemoveLauncher
        </Button>
      </div>

      {modalOpen && (
        <CustomerAssignmentModal
          shipment={shipment}
          selectedCustomer={selectedCustomer}
          confirmed={confirmed}
          onConfirmedChange={setConfirmed}
          busy={busy}
          errorMessage={errorMessage}
          onClose={handleDismiss}
          onSubmit={() => setSubmitCount((c) => c + 1)}
          picker={
            <SearchableCombobox<FixtureCustomer>
              id="assignment-customer-input"
              inputRef={pickerInputRef}
              autoFocus
              required
              disabled={busy}
              label={
                reassignMode ? "Khách hàng mới" : "Khách hàng cần liên kết"
              }
              placeholder="Tìm theo tên, mã khách hàng, số điện thoại..."
              items={filteredCustomers}
              value={selectedCustomer}
              onChange={(next) => {
                setSelectedCustomer(next);
                setErrorMessage(null);
              }}
              searchValue={searchValue}
              onSearchChange={setSearchValue}
              open={pickerOpen}
              onOpenChange={(nextOpen) => {
                setPickerOpen(nextOpen);
                if (!nextOpen) setSearchValue("");
              }}
              datasetKey={`${scenario}|${searchValue}|${pickerRetryRecovered}`}
              getItemKey={(item) => item.id}
              getItemLabel={getCustomerLabel}
              renderItem={(item, state) => (
                <CustomerOption item={item} state={state} />
              )}
              renderSelected={(item) => (
                <CustomerSelectedPresentation item={item} />
              )}
              status={pickerStatus}
              pagination={pagination}
              formatResultCount={({ loadedCount }) =>
                `Hiển thị ${loadedCount} khách hàng hợp lệ`
              }
            />
          }
        />
      )}

      {detailOpen && (
        <PackageDetailDrawer
          id={REFERENCE_DETAILS[0].id}
          api={DETAIL_REGRESSION_API}
          onClose={() => setDetailOpen(false)}
        />
      )}

      <output hidden data-assignment-fixture-state>
        {JSON.stringify({
          scenario,
          modalOpen,
          detailOpen,
          reassignMode,
          selectedId: selectedCustomer?.id ?? null,
          confirmed,
          busy,
          pickerOpen,
          pickerRetryRecovered,
          submitCount,
          dismissCount,
        })}
      </output>
    </main>
  );
}

const el = document.getElementById("fixture-root");
if (el) {
  const params = new URLSearchParams(window.location.search);
  createRoot(el).render(<FixtureApp params={params} />);
}
