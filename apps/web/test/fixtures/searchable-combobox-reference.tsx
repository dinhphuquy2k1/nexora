import { useState } from "react";
import { Link2, X } from "lucide-react";
import {
  Button,
  Overlay,
  SearchableCombobox,
  type ComboboxOptionState,
  type ComboboxPagination,
  type SearchableComboboxStatus,
} from "@nexora/ui";
import styles from "./searchable-combobox-reference.module.css";

interface ReferenceCustomer {
  id: string;
  name: string;
  customerCode: string;
  phone: string;
  accountUsername?: string;
  inactive?: boolean;
}

const customers: ReferenceCustomer[] = [
  {
    id: "reference-001",
    name: "Nguyễn Thị Lan",
    customerCode: "KH000125",
    phone: "0988 123 456",
    accountUsername: "lannguyen.fashion",
  },
  {
    id: "reference-002",
    name: "Trần Hoàng Long",
    customerCode: "KH000126",
    phone: "0903 456 789",
    accountUsername: "hoanglong.elec",
  },
  {
    id: "reference-003",
    name: "Lê Thu Hương",
    customerCode: "KH000127",
    phone: "0977 889 900",
    accountUsername: "thuhuong.shop",
  },
  {
    id: "reference-004",
    name: "Vũ Thị Ngọc Ánh",
    customerCode: "KH000129",
    phone: "0934 567 890",
    accountUsername: "ngocanh.pet",
  },
  {
    id: "reference-005",
    name: "Đặng Tuấn Anh",
    customerCode: "KH000130",
    phone: "0945 678 123",
    accountUsername: "tuananh.cargo",
  },
  {
    id: "reference-006",
    name: "Hoàng Kim Ngân",
    customerCode: "KH000131",
    phone: "0965 432 109",
    accountUsername: "kimngan.mebe",
  },
  {
    id: "reference-007",
    name: "Đỗ Thùy Trang",
    customerCode: "KH000133",
    phone: "0915 888 999",
    accountUsername: "thuytrang.lux",
  },
  {
    id: "reference-008",
    name: "Ngô Quốc Bảo",
    customerCode: "KH000134",
    phone: "0983 456 012",
    accountUsername: "quocbao.decor",
  },
  {
    id: "reference-009",
    name: "Phan Thị Mai Ly",
    customerCode: "KH000135",
    phone: "0908 776 543",
    accountUsername: "maily.brandhouse",
  },
  {
    id: "reference-010",
    name: "Nguyễn Thị Lan",
    customerCode: "KH000137",
    phone: "0914 667 889",
    accountUsername: "lannt.hcm",
  },
  {
    id: "reference-011",
    name: "Công ty TNHH Thương mại Xuất nhập khẩu Thiết bị Gia dụng Đông Dương",
    customerCode: "KH000138",
    phone: "0909 554 321",
    accountUsername: "dongduong.import",
  },
];

const inactiveCustomer: ReferenceCustomer = {
  id: "reference-inactive",
  name: "Phạm Minh Đức",
  customerCode: "KH000128",
  phone: "0918 334 455",
  accountUsername: "ducpham.tech",
  inactive: true,
};

const openScenarios = new Set([
  "open",
  "selected-open",
  "empty",
  "loading",
  "error",
  "loading-more",
  "load-more-error",
  "complete",
  "complete-default",
  "unknown-total",
  "disabled",
  "disabled-selected",
  "all-disabled",
  "long-count",
]);

function getInitials(name: string) {
  const words = name.trim().split(/\s+/);
  const first = words[0].charAt(0);
  const last = words.length > 1 ? (words.at(-1)?.charAt(0) ?? "") : "";
  return (first + last).toUpperCase();
}

function getLabel(item: ReferenceCustomer) {
  return `${item.name} (${item.customerCode}) · ${item.phone}`;
}

function ReferenceSelectedIdentity({ item }: { item: ReferenceCustomer }) {
  return (
    <div className={styles.selectedIdentity} data-reference-selected>
      <span
        className={styles.selectedAvatar}
        data-reference-selected-avatar
        aria-hidden="true"
      >
        {getInitials(item.name)}
      </span>
      <div className={styles.selectedText} title={getLabel(item)}>
        <span className={styles.selectedName} data-reference-selected-name>
          {item.name}
        </span>
        <span className={styles.selectedCode} data-reference-selected-code>
          ({item.customerCode})
        </span>
        <span className={styles.selectedPhone} data-reference-selected-phone>
          · {item.phone}
        </span>
      </div>
    </div>
  );
}

function ReferenceOption({
  item,
  state,
}: {
  item: ReferenceCustomer;
  state: ComboboxOptionState;
}) {
  return (
    <div
      className={styles.optionIdentity}
      data-reference-option={item.id}
      data-selected={state.selected || undefined}
      data-highlighted={state.highlighted || undefined}
      data-disabled={state.disabled || undefined}
    >
      <span
        className={styles.optionAvatar}
        data-reference-option-avatar
        aria-hidden="true"
      >
        {getInitials(item.name)}
      </span>
      <div className={styles.optionText}>
        <div className={styles.optionPrimary}>
          <span
            className={styles.optionName}
            title={item.name}
            data-reference-option-name
          >
            {item.name}
          </span>
        </div>
        <div className={styles.optionMetadata} data-reference-option-metadata>
          <span className={styles.optionCode}>{item.customerCode}</span>
          <span className={styles.metadataSeparator} aria-hidden="true">
            ·
          </span>
          <span className={styles.optionPhone}>{item.phone}</span>
          {item.accountUsername && (
            <>
              <span
                className={`${styles.metadataSeparator} ${styles.usernameSeparator}`}
                aria-hidden="true"
              >
                ·
              </span>
              <span className={styles.optionUsername}>
                @{item.accountUsername}
              </span>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export function SearchableComboboxReference({
  params,
}: {
  params: URLSearchParams;
}) {
  const scenario = params.get("scenario") ?? "closed";
  const launchFromButton = params.get("launch") === "1";
  const [modalOpen, setModalOpen] = useState(!launchFromButton);
  const [open, setOpen] = useState(openScenarios.has(scenario));
  const [value, setValue] = useState<ReferenceCustomer | null>(() => {
    if (scenario === "disabled-selected") return inactiveCustomer;
    if (scenario === "long-selected") return customers.at(-1) ?? null;
    if (scenario === "selected" || scenario === "selected-open")
      return customers[0];
    return null;
  });
  const [query, setQuery] = useState(
    scenario === "empty" ? "Không có hồ sơ này" : "",
  );
  const [retry, setRetry] = useState(false);
  const [selectionCount, setSelectionCount] = useState(0);
  const normalized = query.trim().toLowerCase();
  let options = customers;
  if (scenario === "all-disabled") options = [inactiveCustomer];
  if (scenario === "disabled" || scenario === "disabled-selected")
    options = [inactiveCustomer, ...customers];
  const visible = options.filter(
    (customer) =>
      getLabel(customer).toLowerCase().includes(normalized) ||
      customer.phone
        .replaceAll(" ", "")
        .includes(normalized.replaceAll(" ", "")) ||
      customer.accountUsername?.includes(normalized),
  );
  let status: SearchableComboboxStatus = visible.length
    ? { kind: "ready" }
    : { kind: "empty" };
  let pagination: ComboboxPagination | undefined;
  if (scenario === "loading") status = { kind: "loading" };
  if (scenario === "error" && !retry) {
    status = {
      kind: "error",
      message: "Không thể tải danh sách khách hàng",
      onRetry: () => setRetry(true),
    };
  }
  if (scenario === "complete" || scenario === "complete-default")
    pagination = { kind: "complete", total: customers.length };
  if (
    scenario === "loading-more" ||
    (retry && scenario === "load-more-error")
  ) {
    pagination = { kind: "loading-more", total: customers.length };
  }
  if (scenario === "unknown-total") pagination = { kind: "loading-more" };
  if (scenario === "load-more-error" && !retry) {
    pagination = {
      kind: "load-more-error",
      total: customers.length,
      message: "Không thể tải thêm khách hàng",
      onRetry: () => setRetry(true),
    };
  }

  const usesDefaultCount =
    scenario === "unknown-total" ||
    scenario === "complete-default" ||
    scenario === "disabled" ||
    scenario === "disabled-selected" ||
    scenario === "all-disabled" ||
    scenario === "loading-more" ||
    scenario === "load-more-error";
  const fieldWidth = Number(params.get("field"));
  const narrowWidth = [240, 280, 320].includes(fieldWidth)
    ? fieldWidth
    : undefined;
  function dismiss() {
    setOpen(false);
    setModalOpen(false);
  }

  if (launchFromButton && !modalOpen) {
    return (
      <Button data-reference-launch onClick={() => setModalOpen(true)}>
        Gắn khách hàng
      </Button>
    );
  }

  return (
    <Overlay
      open={modalOpen}
      onDismiss={dismiss}
      label="Gắn khách hàng"
      className={styles.referenceModal}
    >
      <header className={styles.header} data-reference-header>
        <span className={styles.headerIcon} aria-hidden="true">
          <Link2 />
        </span>
        <div className={styles.headerText}>
          <h1>Gắn khách hàng</h1>
          <p>Liên kết kiện hàng với khách hàng trên Nexora.</p>
        </div>
        <Button
          className={styles.headerClose}
          variant="ghost"
          icon
          aria-label="Đóng"
          onClick={dismiss}
        >
          <X aria-hidden="true" />
        </Button>
      </header>
      <div className={styles.body} data-reference-body>
        <dl className={styles.summary}>
          <div>
            <dt>Mã vận đơn</dt>
            <dd className={styles.tracking}>SF294810293</dd>
          </div>
          <div>
            <dt>Nguồn dữ liệu</dt>
            <dd>Uniship · Tài khoản chính</dd>
          </div>
          <div>
            <dt>Tên sản phẩm</dt>
            <dd title="Áo khoác phao nữ dáng ngắn">
              Áo khoác phao nữ dáng ngắn
            </dd>
          </div>
          <div>
            <dt>Khách hàng hiện tại</dt>
            <dd className={styles.unlinked}>Chưa liên kết</dd>
          </div>
        </dl>
        <div className={styles.selectorHost} style={{ maxWidth: narrowWidth }}>
          <SearchableCombobox
            id="reference-customer-selector"
            label="Khách hàng cần liên kết"
            placeholder="Tìm theo tên, mã khách hàng, số điện thoại..."
            size="default"
            required
            items={
              pagination && pagination.kind !== "complete"
                ? visible.slice(0, 5)
                : visible
            }
            value={value}
            onChange={(item) => {
              setValue(item);
              setSelectionCount((count) => count + 1);
            }}
            open={open}
            onOpenChange={(nextOpen) => {
              setOpen(nextOpen);
              if (!nextOpen) setQuery("");
            }}
            searchValue={query}
            onSearchChange={setQuery}
            datasetKey={query}
            status={status}
            pagination={pagination}
            getItemKey={(item) => item.id}
            getItemLabel={getLabel}
            isItemDisabled={(item) => Boolean(item.inactive)}
            renderItem={(item, state) => (
              <ReferenceOption item={item} state={state} />
            )}
            renderSelected={(item) => <ReferenceSelectedIdentity item={item} />}
            formatResultCount={
              usesDefaultCount
                ? undefined
                : ({ loadedCount }) => {
                    const count = `Hiển thị ${loadedCount} khách hàng hợp lệ`;
                    return scenario === "long-count"
                      ? `${count} theo bộ lọc từ danh sách hiện tại: ${"KhachHang".repeat(15)}`
                      : count;
                  }
            }
          />
        </div>
        <output hidden data-reference-selection>
          {JSON.stringify({ id: value?.id ?? null, count: selectionCount })}
        </output>
        <footer className={styles.actions} data-reference-actions>
          <Button variant="secondary" onClick={dismiss}>
            Hủy
          </Button>
          <Button disabled={value === null} onClick={dismiss}>
            Gắn khách hàng
          </Button>
        </footer>
      </div>
    </Overlay>
  );
}
