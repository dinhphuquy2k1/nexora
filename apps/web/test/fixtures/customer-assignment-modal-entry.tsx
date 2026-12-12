// Isolated actual-component fixture for NEXORA-080 Task 01 acceptance; never imported in production routes.
import { useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { Link2, X } from "lucide-react";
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
  type AssignmentConfirmation,
  type AssignmentCustomerSummary,
  type CustomerAssignmentShipment,
} from "../../features/retail-packages/CustomerAssignmentModal";
import { PackageDetailDrawer } from "../../features/retail-packages/PackageDetailDrawer";
import {
  createRetailFixtureApi,
  REFERENCE_DETAILS,
} from "./retail-packages.ts";
import {
  formatCustomerAccessibleLabel,
  getCustomerInitials,
} from "../../features/customers/CustomerPicker";
import pickerStyles from "../../features/customers/CustomerPicker.module.css";
import styles from "./customer-assignment-modal-entry.module.css";

interface FixtureCustomer extends AssignmentCustomerSummary {
  phone: string;
}

const FIXTURE_CUSTOMERS: FixtureCustomer[] = [
  {
    id: "00000000-0000-4000-8000-000000000001",
    code: "KH000125",
    name: "Nguyễn Thị Lan",
    phone: "0988 123 456",
    status: CustomerStatus.ACTIVE,
  },
  {
    id: "00000000-0000-4000-8000-000000000002",
    code: "KH000126",
    name: "Trần Hoàng Long",
    phone: "0903 456 789",
    status: CustomerStatus.ACTIVE,
  },
  {
    id: "00000000-0000-4000-8000-000000000003",
    code: "KH000127",
    name: "Lê Thu Hương",
    phone: "0977 889 900",
    status: CustomerStatus.ACTIVE,
  },
  {
    id: "00000000-0000-4000-8000-000000000004",
    code: "KH000129",
    name: "Vũ Thị Ngọc Ánh",
    phone: "0934 567 890",
    status: CustomerStatus.ACTIVE,
  },
  {
    id: "00000000-0000-4000-8000-000000000005",
    code: "KH000130",
    name: "Đặng Tuấn Anh",
    phone: "0945 678 123",
    status: CustomerStatus.ACTIVE,
  },
  {
    id: "00000000-0000-4000-8000-000000000006",
    code: "KH000131",
    name: "Hoàng Kim Ngân",
    phone: "0965 432 109",
    status: CustomerStatus.ACTIVE,
  },
  {
    id: "00000000-0000-4000-8000-000000000007",
    code: "KH000133",
    name: "Đỗ Thùy Trang",
    phone: "0915 888 999",
    status: CustomerStatus.ACTIVE,
  },
  {
    id: "00000000-0000-4000-8000-000000000008",
    code: "KH000134",
    name: "Ngô Quốc Bảo",
    phone: "0983 456 012",
    status: CustomerStatus.ACTIVE,
  },
  {
    id: "00000000-0000-4000-8000-000000000009",
    code: "KH000135",
    name: "Phan Thị Mai Ly",
    phone: "0908 776 543",
    status: CustomerStatus.ACTIVE,
  },
  {
    id: "00000000-0000-4000-8000-000000000010",
    code: "KH000137",
    name: "Nguyễn Thị Lan",
    phone: "0914 667 889",
    status: CustomerStatus.ACTIVE,
  },
  {
    id: "00000000-0000-4000-8000-000000000011",
    code: "KH000138",
    name: "Công ty TNHH Thương mại Xuất nhập khẩu Thiết bị Gia dụng Đông Dương",
    phone: "0909 554 321",
    status: CustomerStatus.ACTIVE,
  },
  {
    id: "00000000-0000-4000-8000-000000000012",
    code: "KH000139",
    name: "Phạm Minh Tuấn",
    phone: "",
    status: CustomerStatus.ACTIVE,
  },
  {
    id: "00000000-0000-4000-8000-000000000013",
    code: "KH-2026-ENTERPRISE-EXTENDED-CODE-998877665544332211",
    name: "Tập đoàn Vận tải và Thương mại Điện tử Toàn Cầu Phương Đông Mở Rộng",
    phone: "0919 888 777",
    status: CustomerStatus.ACTIVE,
  },
];

const UNLINKED_SHIPMENT: CustomerAssignmentShipment = {
  id: "00000000-0000-4000-8000-000000000101",
  trackingCode: "SF294810293",
  carrierLabel: "Uniship",
  productName: "Áo khoác phao nữ lông vũ phong cách tối giản giữ ấm mùa đông",
  customerId: null,
  customer: null,
};

const LINKED_SHIPMENT: CustomerAssignmentShipment = {
  id: "00000000-0000-4000-8000-000000000102",
  trackingCode: "SF294810293",
  carrierLabel: "Uniship",
  productName: "Áo khoác phao nữ lông vũ phong cách tối giản giữ ấm mùa đông",
  customerId: "00000000-0000-4000-8000-000000000001",
  customer: {
    id: "00000000-0000-4000-8000-000000000001",
    code: "KH000125",
    name: "Nguyễn Thị Lan",
    status: CustomerStatus.ACTIVE,
  },
};

const LONG_SHIPMENT: CustomerAssignmentShipment = {
  id: "00000000-0000-4000-8000-000000000103",
  trackingCode: "SFTRACKINGVERYLONG20261206999988887777666655554444",
  carrierLabel:
    "Uniship Express Logistics Corridor Cross-Border Synchronization Channel",
  productName:
    "Bộ sản phẩm thiết bị gia dụng thông minh đa năng nhập khẩu chính ngạch phiên bản giới hạn 2026",
  customerId: "00000000-0000-4000-8000-000000000013",
  customer: {
    id: "00000000-0000-4000-8000-000000000013",
    code: "KH-2026-ENTERPRISE-EXTENDED-CODE-998877665544332211",
    name: "Công ty TNHH Thương mại Xuất nhập khẩu Thiết bị Gia dụng Đông Dương Phiên Bản Doanh Nghiệp Dài",
    status: CustomerStatus.ACTIVE,
  },
};

const DETAIL_REGRESSION_API = createRetailFixtureApi(REFERENCE_DETAILS);

function CustomerOption({
  item,
  state,
}: {
  item: FixtureCustomer;
  state: ComboboxOptionState;
}) {
  return (
    <div
      className={pickerStyles.optionIdentity}
      data-selected={state.selected || undefined}
      data-fixture-option={item.id}
    >
      <span className={pickerStyles.optionAvatar} aria-hidden="true">
        {getCustomerInitials(item.name)}
      </span>
      <div className={pickerStyles.optionText}>
        <div className={pickerStyles.optionName}>{item.name}</div>
        <div className={pickerStyles.optionMetadata}>
          <span className={pickerStyles.optionCode}>{item.code}</span>
          {item.phone && (
            <>
              <span
                className={pickerStyles.metadataSeparator}
                aria-hidden="true"
              >
                ·
              </span>
              <span className={pickerStyles.optionPhone}>{item.phone}</span>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function CustomerSelectedPresentation({ item }: { item: FixtureCustomer }) {
  return (
    <span className={pickerStyles.selectedIdentity} data-fixture-selected>
      <span className={pickerStyles.selectedAvatar} aria-hidden="true">
        {getCustomerInitials(item.name)}
      </span>
      <span
        className={pickerStyles.selectedText}
        title={formatCustomerAccessibleLabel(item)}
      >
        <span className={pickerStyles.selectedName} data-fixture-selected-name>
          {item.name}
        </span>
        <span className={pickerStyles.selectedCode} data-fixture-selected-code>
          ({item.code})
        </span>
        {item.phone && (
          <span
            className={pickerStyles.selectedPhone}
            data-fixture-selected-phone
          >
            · {item.phone}
          </span>
        )}
      </span>
    </span>
  );
}

interface FixtureSelectionState {
  selectedCustomer: FixtureCustomer | null;
  confirmation: AssignmentConfirmation | null;
}

const INACTIVE_FIXTURE_CUSTOMER: FixtureCustomer = {
  id: "00000000-0000-4000-8000-000000000014",
  code: "KH000199",
  name: "Khách hàng ngừng hoạt động",
  phone: "0900 000 000",
  status: CustomerStatus.INACTIVE,
};

function getInitialSelection(scenario: string): FixtureSelectionState {
  if (
    scenario === "assign-selected" ||
    scenario === "assign-submitting" ||
    scenario === "assign-error-submit"
  ) {
    return { selectedCustomer: FIXTURE_CUSTOMERS[0], confirmation: null };
  }
  if (scenario === "assign-selected-long-customer") {
    return { selectedCustomer: FIXTURE_CUSTOMERS[12], confirmation: null };
  }
  if (scenario === "assign-selected-long-name") {
    return { selectedCustomer: FIXTURE_CUSTOMERS[10], confirmation: null };
  }
  if (scenario === "assign-selected-no-phone") {
    return { selectedCustomer: FIXTURE_CUSTOMERS[11], confirmation: null };
  }
  if (
    scenario === "reassign-selected" ||
    scenario === "reassign-unconfirmed" ||
    scenario === "assign-inconsistent-null" ||
    scenario === "assign-inconsistent-mismatch"
  ) {
    return { selectedCustomer: FIXTURE_CUSTOMERS[1], confirmation: null };
  }
  if (scenario === "long-content") {
    return { selectedCustomer: FIXTURE_CUSTOMERS[10], confirmation: null };
  }
  if (scenario === "assign-inconsistent-unlinked") {
    return { selectedCustomer: FIXTURE_CUSTOMERS[0], confirmation: null };
  }
  if (
    scenario === "reassign-confirmed" ||
    scenario === "reassign-submitting" ||
    scenario === "reassignment-short-viewport"
  ) {
    return {
      selectedCustomer: FIXTURE_CUSTOMERS[1],
      confirmation: {
        shipmentId: LINKED_SHIPMENT.id,
        expectedCustomerId: LINKED_SHIPMENT.customerId ?? "",
        targetCustomerId: FIXTURE_CUSTOMERS[1].id,
      },
    };
  }
  if (scenario === "reassign-same-customer") {
    return { selectedCustomer: FIXTURE_CUSTOMERS[0], confirmation: null };
  }
  return { selectedCustomer: null, confirmation: null };
}

function getInitialOpenFlag(scenario: string): boolean {
  return (
    scenario === "assign-open" ||
    scenario === "assign-hover-option" ||
    scenario === "assign-keyboard-highlight" ||
    scenario === "assign-loading" ||
    scenario === "assign-empty" ||
    scenario === "assign-error"
  );
}

function FixtureApp({ params }: { params: URLSearchParams }) {
  const scenario = params.get("scenario") ?? "assign-default";
  const launch = params.get("launch") === "1";
  const navigationSequence = params.get("navigationSequence") ?? "";

  const isDetailRegression = scenario === "detail-regression";
  const isGhostMatrix = scenario === "ghost-on-dark-matrix";
  const initialReassign =
    scenario.startsWith("reassign") ||
    scenario === "long-content" ||
    scenario === "assign-inconsistent-null" ||
    scenario === "assign-inconsistent-mismatch";
  const initialInconsistentKind: "none" | "null" | "mismatch" | "unlinked" =
    scenario === "assign-inconsistent-null"
      ? "null"
      : scenario === "assign-inconsistent-mismatch"
        ? "mismatch"
        : scenario === "assign-inconsistent-unlinked"
          ? "unlinked"
          : "none";

  const [modalOpen, setModalOpen] = useState(
    !launch && !isDetailRegression && !isGhostMatrix,
  );
  const [detailOpen, setDetailOpen] = useState(isDetailRegression && !launch);
  const [launcherMounted, setLauncherMounted] = useState(true);
  const [reassignMode, setReassignMode] = useState(initialReassign);
  const [inconsistentKind, setInconsistentKind] = useState<
    "none" | "null" | "mismatch" | "unlinked"
  >(initialInconsistentKind);
  const [selection, setSelection] = useState<FixtureSelectionState>(() =>
    getInitialSelection(scenario),
  );
  const [busy, setBusy] = useState(
    scenario === "assign-submitting" || scenario === "reassign-submitting",
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(
    scenario === "assign-error-submit"
      ? "Không thể liên kết khách hàng. Kiện hàng đã thay đổi trạng thái."
      : scenario === "reassignment-short-viewport" ||
          scenario === "long-content"
        ? "Không thể cập nhật liên kết khách hàng cho mã vận đơn SFTRACKINGVERYLONG20261206999988887777666655554444 tại thời điểm hiện tại. Vui lòng kiểm tra lại dữ liệu và thử lại sau."
        : null,
  );
  const [pickerOpen, setPickerOpen] = useState(() =>
    getInitialOpenFlag(scenario),
  );
  const [searchValue, setSearchValue] = useState(
    scenario === "assign-empty" ? "KhongTonTai" : "",
  );
  const [pickerRetryRecovered, setPickerRetryRecovered] = useState(false);
  const [submitCount, setSubmitCount] = useState(0);
  const [dismissCount, setDismissCount] = useState(0);
  const [ghostMatrixClicks, setGhostMatrixClicks] = useState(0);
  const pickerInputRef = useRef<HTMLInputElement>(null);

  const shipment: CustomerAssignmentShipment = useMemo(() => {
    if (inconsistentKind === "null") {
      return { ...LINKED_SHIPMENT, customer: null };
    }
    if (inconsistentKind === "mismatch") {
      return {
        ...LINKED_SHIPMENT,
        customer: {
          id: "00000000-0000-4000-8000-000000000015",
          code: "KH000999",
          name: "Khách hàng lệch projection",
          status: CustomerStatus.ACTIVE,
        },
      };
    }
    if (inconsistentKind === "unlinked") {
      return {
        ...UNLINKED_SHIPMENT,
        customer: LINKED_SHIPMENT.customer,
      };
    }
    if (scenario === "long-content") return LONG_SHIPMENT;
    return reassignMode ? LINKED_SHIPMENT : UNLINKED_SHIPMENT;
  }, [scenario, reassignMode, inconsistentKind]);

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
    total: filteredCustomers.length,
  };

  function selectCustomerAndInvalidate(nextCustomer: FixtureCustomer | null) {
    setSelection((previous) => ({
      selectedCustomer: nextCustomer,
      confirmation:
        previous.selectedCustomer?.id === nextCustomer?.id &&
        nextCustomer?.status === CustomerStatus.ACTIVE
          ? previous.confirmation
          : null,
    }));
    setErrorMessage(null);
  }

  function openModalForScenario() {
    setReassignMode(initialReassign);
    setInconsistentKind(initialInconsistentKind);
    setSelection(getInitialSelection(scenario));
    setSearchValue(scenario === "assign-empty" ? "KhongTonTai" : "");
    setPickerOpen(
      launch && scenario === "assign-default"
        ? false
        : getInitialOpenFlag(scenario) || launch,
    );
    setPickerRetryRecovered(false);
    setBusy(
      scenario === "assign-submitting" || scenario === "reassign-submitting",
    );
    setErrorMessage(
      scenario === "assign-error-submit"
        ? "Không thể liên kết khách hàng. Kiện hàng đã thay đổi trạng thái."
        : scenario === "reassignment-short-viewport" ||
            scenario === "long-content"
          ? "Không thể cập nhật liên kết khách hàng cho mã vận đơn SFTRACKINGVERYLONG20261206999988887777666655554444 tại thời điểm hiện tại. Vui lòng kiểm tra lại dữ liệu và thử lại sau."
          : null,
    );
    setModalOpen(true);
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
          onClick={() => {
            setReassignMode((r) => !r);
            setSelection((prev) => ({
              selectedCustomer: prev.selectedCustomer,
              confirmation: null,
            }));
          }}
        >
          ToggleReassign:{String(reassignMode)}
        </Button>
        <Button
          id="fixture-select-c2"
          type="button"
          variant="secondary"
          onClick={() => selectCustomerAndInvalidate(FIXTURE_CUSTOMERS[1])}
        >
          SelectKH000126
        </Button>
        <Button
          id="fixture-select-c3"
          type="button"
          variant="secondary"
          onClick={() => selectCustomerAndInvalidate(FIXTURE_CUSTOMERS[2])}
        >
          SelectKH000127
        </Button>
        <Button
          id="fixture-select-inactive"
          type="button"
          variant="secondary"
          onClick={() => selectCustomerAndInvalidate(INACTIVE_FIXTURE_CUSTOMER)}
        >
          SelectInactive
        </Button>
        <Button
          id="fixture-toggle-inconsistent"
          type="button"
          variant="secondary"
          onClick={() => {
            setInconsistentKind((k) => (k === "none" ? "null" : "none"));
            setSelection((prev) => ({
              selectedCustomer: prev.selectedCustomer,
              confirmation: null,
            }));
          }}
        >
          ToggleInconsistent:{inconsistentKind}
        </Button>
        <Button
          id="launch-detail-trigger"
          type="button"
          variant="secondary"
          onClick={() => setDetailOpen(true)}
        >
          Chi tiết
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
          selectedCustomer={selection.selectedCustomer}
          confirmation={selection.confirmation}
          onConfirmationChange={(nextConfirmation) =>
            setSelection((prev) => ({
              ...prev,
              confirmation: nextConfirmation,
            }))
          }
          busy={busy}
          errorMessage={errorMessage}
          onClose={handleDismiss}
          onSubmit={() => setSubmitCount((c) => c + 1)}
          picker={
            <div className={pickerStyles.selectorHost}>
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
                value={selection.selectedCustomer}
                onChange={(next) => {
                  selectCustomerAndInvalidate(next);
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
                getItemLabel={formatCustomerAccessibleLabel}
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
            </div>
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

      {scenario === "ghost-on-dark-matrix" && (
        <section
          className={styles.ghostMatrixSurface}
          data-ghost-matrix="ready"
        >
          <Button
            id="ghost-matrix-default"
            type="button"
            variant="ghost-on-dark"
            size="default"
            icon
            aria-label="Dark Ghost Default"
            onClick={() => setGhostMatrixClicks((c) => c + 1)}
          >
            <X aria-hidden="true" />
          </Button>
          <Button
            id="ghost-matrix-medium"
            type="button"
            variant="ghost-on-dark"
            size="medium"
            icon
            aria-label="Dark Ghost Medium"
            onClick={() => setGhostMatrixClicks((c) => c + 1)}
          >
            <X aria-hidden="true" />
          </Button>
          <Button
            id="ghost-matrix-large"
            type="button"
            variant="ghost-on-dark"
            size="large"
            icon
            aria-label="Dark Ghost Large"
            onClick={() => setGhostMatrixClicks((c) => c + 1)}
          >
            <Link2 aria-hidden="true" />
          </Button>
          <Button
            id="ghost-matrix-disabled"
            type="button"
            variant="ghost-on-dark"
            size="default"
            icon
            disabled
            aria-label="Dark Ghost Disabled"
            onClick={() => setGhostMatrixClicks((c) => c + 1)}
          >
            <X aria-hidden="true" />
          </Button>
        </section>
      )}

      <output hidden data-assignment-fixture-state>
        {JSON.stringify({
          scenario,
          navigationSequence,
          modalOpen,
          detailOpen,
          reassignMode,
          inconsistentKind,
          selectedId: selection.selectedCustomer?.id ?? null,
          confirmation: selection.confirmation,
          searchValue,
          filteredCount: filteredCustomers.length,
          busy,
          pickerOpen,
          pickerRetryRecovered,
          submitCount,
          dismissCount,
          ghostMatrixClicks,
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
