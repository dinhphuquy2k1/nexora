import {
  type Dispatch,
  type SetStateAction,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { Button, Checkbox, Pager, SearchInput, StatusBadge } from "@nexora/ui";
import {
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Search,
  X,
} from "lucide-react";
import {
  CustomerInputLimits,
  CustomerStatus,
  CustomerStatusLabelsVi,
} from "@nexora/shared";
import { ShipmentSearchLimits } from "@nexora/shared/shipment";
import { customerApi } from "../customers/api.ts";
import { customerError } from "../customers/errors.ts";
import {
  CUSTOMER_PICKER_DEBOUNCE_MS,
  normalizeCustomerSearchQuery,
} from "../customers/customer-picker-state.ts";
import {
  customerName,
  customerLabels,
  type CustomerLabels,
  type CustomerLabel,
} from "./filter-display.ts";
import { getCurrentSessionEpoch } from "../../lib/api/workspace-auth.ts";
import { pageWindow } from "../../lib/pagination.ts";
import styles from "./retail-filters.module.css";

const pageSize = 5;
type Page = Awaited<ReturnType<typeof customerApi.list>>;

export function FilterCustomerOptions({
  excluding,
  known,
  setKnown,
  selected,
  onChange,
}: {
  excluding: boolean;
  known: CustomerLabels;
  setKnown: Dispatch<SetStateAction<CustomerLabels>>;
  selected: readonly string[];
  onChange: (ids: string[]) => void;
}) {
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [onlySelected, setOnlySelected] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const [selectionError, setSelectionError] = useState("");
  const checkRef = useRef<HTMLInputElement>(null);
  const latestSelected = useRef(selected);
  latestSelected.current = selected;
  const q = normalizeCustomerSearchQuery(search);
  const epoch = getCurrentSessionEpoch();
  const key = JSON.stringify([epoch, q, page, refresh]);
  const [read, setRead] = useState<{
    key: string;
    page?: Page;
    error?: string;
  }>();
  useLayoutEffect(() => {
    setRead(undefined);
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
              ) {
                setRead({ key, page: result });
                const ids = latestSelected.current;
                setKnown((previous) =>
                  customerLabels(ids, previous, result.customers),
                );
              }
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
  }, [epoch, key, onlySelected, page, q, setKnown]);
  const current = read?.key === key ? read : undefined;
  const total = onlySelected
    ? selected.length
    : current?.page?.pagination.total;
  const totalPages = Math.max(1, Math.ceil((total ?? 0) / pageSize));
  const currentPage = Math.min(page, totalPages);
  const shown = onlySelected
    ? selected
        .slice((currentPage - 1) * pageSize, currentPage * pageSize)
        .map((id) => ({ id, customer: known.get(id) }))
    : (current?.page?.customers ?? []).map((customer) => ({
        id: customer.id.toLowerCase(),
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
      // The browser clears indeterminate on click even when the union is rejected.
      if (checkRef.current) checkRef.current.indeterminate = mixed;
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
    setKnown((previous) =>
      customerLabels(
        next,
        previous,
        onlySelected ? [] : current?.page?.customers,
      ),
    );
    onChange(next);
  }
  function changeView(value: boolean) {
    setOnlySelected(value);
    setPage(1);
    setSearch("");
  }
  const loading = !onlySelected && !current;
  const error = !onlySelected ? current?.error : undefined;
  function personName(id: string) {
    return known.has(id) ? customerName(id, known) : id;
  }
  function optionLabel(
    customer: (CustomerLabel & { phone?: string }) | undefined,
    id: string,
  ) {
    return (
      <span className={styles.customerOption}>
        <span>
          <strong>{customer?.name ?? "Khách hàng chưa có thông tin"}</strong>
          <small>
            {customer?.code ?? id}
            {!onlySelected && customer?.phone && " · " + customer.phone}
          </small>
        </span>
        {customer &&
          (customer.status === CustomerStatus.ACTIVE ? (
            <small>{CustomerStatusLabelsVi[customer.status]}</small>
          ) : (
            <StatusBadge ok={null}>
              {CustomerStatusLabelsVi[customer.status]}
            </StatusBadge>
          ))}
      </span>
    );
  }
  return (
    <div className={styles.options}>
      <div className={styles.between}>
        <span className={styles.hint}>
          <strong>
            {excluding ? "Loại trừ" : "Đã chọn"} {selected.length} khách hàng
          </strong>{" "}
          · Tối đa {ShipmentSearchLimits.setValues}
        </span>
        {selected.length > 0 && (
          <Button presentation="inline" onClick={() => toggle(selected, false)}>
            Bỏ chọn tất cả
          </Button>
        )}
      </div>
      {selected.length > 0 && (
        <div className={styles.selectedOptions} aria-label="Khách hàng đã chọn">
          {selected.slice(0, 2).map((id) => (
            <span className={styles.optionChip} key={id}>
              <span title={personName(id)}>{customerName(id, known)}</span>
              <Button
                presentation="compact"
                aria-label={`Bỏ chọn ${personName(id)}`}
                onClick={() => toggle([id], false)}
              >
                <X size={12} />
              </Button>
            </span>
          ))}
          {selected.length > 2 && (
            <Button
              presentation="inline"
              aria-label={`+${selected.length - 2} khách hàng`}
              onClick={() => changeView(true)}
            >
              <span>
                +{selected.length - 2}
                <span className={styles.customerSuffix}> khách hàng</span>
              </span>
            </Button>
          )}
        </div>
      )}
      <div
        className={styles.customerViews}
        role="group"
        aria-label="Danh sách khách hàng"
      >
        <Button
          variant="ghost"
          aria-pressed={!onlySelected}
          onClick={() => changeView(false)}
        >
          Tất cả
        </Button>
        <Button
          variant="ghost"
          aria-pressed={onlySelected}
          onClick={() => changeView(true)}
        >
          Đã chọn ({selected.length})
        </Button>
      </div>
      {!onlySelected && (
        <SearchInput
          data-filter-focus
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
      )}
      <div className={styles.optionList} aria-busy={loading}>
        {!onlySelected && (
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
        )}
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
          <p>
            {onlySelected
              ? "Chưa chọn khách hàng nào."
              : "Không tìm thấy khách hàng."}
          </p>
        )}
        {shown.map(({ id, customer }) =>
          onlySelected ? (
            <div className={styles.selectedCustomerRow} key={id}>
              {optionLabel(customer, id)}
              <Button
                presentation="inline"
                aria-label={`Bỏ khách hàng ${personName(id)}`}
                onClick={() => toggle([id], false)}
              >
                Bỏ chọn
              </Button>
            </div>
          ) : (
            <Checkbox
              key={id}
              checked={selected.includes(id)}
              onChange={(event) => toggle([id], event.target.checked)}
              appearance="accent"
              className={styles.optionRow}
            >
              {optionLabel(customer, id)}
            </Checkbox>
          ),
        )}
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
            summary={
              <span>
                {total} {onlySelected ? "đã chọn" : "kết quả"}
              </span>
            }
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
