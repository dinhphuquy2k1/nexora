import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Button, Checkbox, Pager, SearchInput, StatusBadge } from "@nexora/ui";
import {
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Search,
  X,
} from "lucide-react";
import { CustomerInputLimits, CustomerStatusLabelsVi } from "@nexora/shared";
import { ShipmentSearchLimits } from "@nexora/shared/shipment";
import { customerApi } from "../customers/api.ts";
import { customerError } from "../customers/errors.ts";
import {
  CUSTOMER_PICKER_DEBOUNCE_MS,
  normalizeCustomerSearchQuery,
} from "../customers/customer-picker-state.ts";
import type { Summary } from "../customers/types.ts";
import { getCurrentSessionEpoch } from "../../lib/api/workspace-auth.ts";
import { pageWindow } from "../../lib/pagination.ts";
import styles from "./retail-filters.module.css";

const pageSize = 5;
type Page = Awaited<ReturnType<typeof customerApi.list>>;

export function FilterCustomerOptions({
  selected,
  onChange,
}: {
  selected: readonly string[];
  onChange: (ids: string[]) => void;
}) {
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [onlySelected, setOnlySelected] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const [known, setKnown] = useState<Record<string, Summary>>({});
  const [selectionError, setSelectionError] = useState("");
  const checkRef = useRef<HTMLInputElement>(null);
  const q = normalizeCustomerSearchQuery(search);
  const epoch = getCurrentSessionEpoch();
  const key = JSON.stringify([epoch, q, page, refresh]);
  const [read, setRead] = useState<{
    key: string;
    page?: Page;
    error?: string;
  }>();
  useEffect(() => {
    if (onlySelected) return;
    const controller = new AbortController();
    const timer = setTimeout(
      () => {
        void customerApi
          .list({ ...(q ? { q } : {}), page, pageSize }, controller.signal)
          .then(
            (result) => {
              if (
                !controller.signal.aborted &&
                epoch === getCurrentSessionEpoch()
              )
                setRead({ key, page: result });
            },
            (error: unknown) => {
              if (
                !controller.signal.aborted &&
                epoch === getCurrentSessionEpoch()
              )
                setRead({ key, error: customerError(error).message });
            },
          );
      },
      q ? CUSTOMER_PICKER_DEBOUNCE_MS : 0,
    );
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [epoch, key, onlySelected, page, q]);
  const current = read?.key === key ? read : undefined;
  const selectedOptions = selected.filter(
    (id) =>
      !q ||
      `${known[id]?.name ?? ""} ${known[id]?.code ?? ""} ${id}`
        .toLocaleLowerCase("vi")
        .includes(q.toLocaleLowerCase("vi")),
  );
  const total = onlySelected
    ? selectedOptions.length
    : current?.page?.pagination.total;
  const totalPages = Math.max(1, Math.ceil((total ?? 0) / pageSize));
  const currentPage = Math.min(page, totalPages);
  const shown = onlySelected
    ? selectedOptions
        .slice((currentPage - 1) * pageSize, currentPage * pageSize)
        .map((id) => ({ id, customer: known[id] }))
    : (current?.page?.customers ?? []).map((customer) => ({
        id: customer.id,
        customer,
      }));
  const selectedOnPage = shown.filter(({ id }) => selected.includes(id)).length;
  const allChecked = shown.length > 0 && shown.length === selectedOnPage;
  const mixed = selectedOnPage > 0 && !allChecked;
  useLayoutEffect(() => {
    if (checkRef.current) checkRef.current.indeterminate = mixed;
  }, [mixed, shown.length]);

  function toggle(ids: readonly string[], checked: boolean) {
    const next = checked
      ? [...new Set([...selected, ...ids])]
      : selected.filter((id) => !ids.includes(id));
    if (next.length > ShipmentSearchLimits.setValues) {
      setSelectionError(
        `Chỉ có thể chọn tối đa ${ShipmentSearchLimits.setValues} khách hàng.`,
      );
      return;
    }
    if (onlySelected)
      setPage(
        Math.min(currentPage, Math.max(1, Math.ceil(next.length / pageSize))),
      );
    setSelectionError("");
    setKnown((previous) => {
      const metadata: Record<string, Summary> = {};
      for (const id of next) {
        const customer =
          shown.find((entry) => entry.id === id)?.customer ?? previous[id];
        if (customer) metadata[id] = customer;
      }
      return metadata;
    });
    onChange(next);
  }
  function changeView(value: boolean) {
    setOnlySelected(value);
    setPage(1);
    setSearch("");
  }
  const loading = !onlySelected && !current;
  const error = !onlySelected ? current?.error : undefined;
  return (
    <div className={styles.options}>
      <div className={styles.between}>
        <strong>
          Đã chọn {selected.length}/{ShipmentSearchLimits.setValues} khách hàng
        </strong>
        {selected.length > 0 && (
          <Button presentation="inline" onClick={() => toggle(selected, false)}>
            Xóa lựa chọn
          </Button>
        )}
      </div>
      {selected.length > 0 && (
        <div className={styles.selectedOptions} aria-label="Khách hàng đã chọn">
          {selected.slice(0, 3).map((id) => (
            <span className={styles.optionChip} key={id}>
              <span title={known[id]?.name ?? id}>{known[id]?.name ?? id}</span>
              <Button
                presentation="compact"
                aria-label={`Bỏ chọn ${known[id]?.name ?? id}`}
                onClick={() => toggle([id], false)}
              >
                <X size={12} />
              </Button>
            </span>
          ))}
          {selected.length > 3 && (
            <Button presentation="inline" onClick={() => changeView(true)}>
              +{selected.length - 3}
            </Button>
          )}
        </div>
      )}
      <div
        className={styles.between}
        role="group"
        aria-label="Danh sách khách hàng"
      >
        <Button
          variant={onlySelected ? "secondary" : "primary"}
          aria-pressed={!onlySelected}
          onClick={() => changeView(false)}
        >
          Tất cả
        </Button>
        <Button
          variant={onlySelected ? "primary" : "secondary"}
          aria-pressed={onlySelected}
          onClick={() => changeView(true)}
        >
          Đã chọn
        </Button>
        <SearchInput
          leadingIcon={<Search />}
          placeholder="Tìm tên, mã, số điện thoại…"
          aria-label="Tìm khách hàng"
          value={search}
          maxLength={CustomerInputLimits.QUERY_TEXT}
          onChange={(event) => {
            setSearch(event.target.value);
            setPage(1);
          }}
        />
      </div>
      <div className={styles.optionList} aria-busy={loading}>
        <Checkbox
          ref={checkRef}
          checked={allChecked}
          aria-checked={mixed ? "mixed" : allChecked}
          disabled={!shown.length}
          onChange={() =>
            toggle(
              shown.map(({ id }) => id),
              !allChecked,
            )
          }
          appearance="accent"
        >
          Chọn tất cả trên trang
        </Checkbox>
        {loading && <p role="status">Đang tải khách hàng…</p>}
        {error && (
          <div role="alert">
            <p>{error}</p>
            <Button
              variant="secondary"
              onClick={() => setRefresh((value) => value + 1)}
            >
              Thử lại
            </Button>
          </div>
        )}
        {!loading && !error && !shown.length && (
          <p>Không tìm thấy khách hàng.</p>
        )}
        {shown.map(({ id, customer }) => (
          <Checkbox
            key={id}
            checked={selected.includes(id)}
            onChange={(event) => toggle([id], event.target.checked)}
            appearance="accent"
            className={styles.optionRow}
          >
            <span className={styles.customerOption}>
              <span>
                <strong>
                  {customer?.name ?? "Khách hàng chưa có thông tin"}
                </strong>
                <small>{customer?.code ?? id}</small>
              </span>
              {customer && (
                <StatusBadge ok={customer.status === "ACTIVE" ? true : null}>
                  {CustomerStatusLabelsVi[customer.status]}
                </StatusBadge>
              )}
            </span>
          </Checkbox>
        ))}
      </div>
      {selectionError && (
        <p className={styles.error} role="alert">
          {selectionError}
        </p>
      )}
      {total !== undefined && totalPages > 1 && (
        <div className={styles.optionPager}>
          <Pager
            page={currentPage}
            pages={pageWindow(currentPage, totalPages)}
            onPage={setPage}
            summary={<span>{total} khách hàng</span>}
            targets={{
              first: 1,
              previous: currentPage - 1,
              next: currentPage + 1,
              last: totalPages,
            }}
            disabled={{
              first: currentPage <= 1,
              previous: currentPage <= 1,
              next: currentPage >= totalPages,
              last: currentPage >= totalPages,
              numbers: false,
            }}
            icons={{
              first: <ChevronsLeft size={14} />,
              previous: <ChevronLeft size={14} />,
              next: <ChevronRight size={14} />,
              last: <ChevronsRight size={14} />,
            }}
            labels={{
              navigation: "Phân trang khách hàng",
              first: "Trang đầu",
              previous: "Trang trước",
              next: "Trang sau",
              last: "Trang cuối",
              page: (n) => `Trang ${n}`,
            }}
          />
        </div>
      )}
    </div>
  );
}
