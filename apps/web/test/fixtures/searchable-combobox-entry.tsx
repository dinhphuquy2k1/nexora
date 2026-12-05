// Isolated actual-component browser fixture; never imported by product routes.
import { useEffect, useRef, useState, type FormEvent } from "react";
import { createRoot } from "react-dom/client";
import { MapPin } from "lucide-react";
import {
  Button,
  Overlay,
  SearchableCombobox,
  type ComboboxOptionState,
  type ComboboxPagination,
  type ControlSize,
  type SearchableComboboxStatus,
} from "@nexora/ui";
import "../../styles/globals.css";
import { SearchableComboboxReference } from "./searchable-combobox-reference";

interface FixtureEntity {
  id: string;
  name: string;
  code: string;
  phone: string;
  group: "alpha" | "beta";
  inactive?: boolean;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].charAt(0).toUpperCase();
  return (parts[0].charAt(0) + parts[parts.length - 1].charAt(0)).toUpperCase();
}

const TOTAL_RECORDS = 1000;
const PAGE_SIZE = 20;

const DATASET: FixtureEntity[] = Array.from(
  { length: TOTAL_RECORDS },
  (_, i) => {
    const num = String(i + 1).padStart(4, "0");
    if (i === 0) {
      return {
        id: "ent-0001",
        name: "Nguyễn Thị Lan",
        code: "ENT-0001",
        phone: "0988 123 456",
        group: "alpha",
      };
    }
    if (i === 1) {
      return {
        id: "ent-0002",
        name: "Nguyễn Thị Lan",
        code: "ENT-0002",
        phone: "0988 777 888",
        group: "alpha",
      };
    }
    if (i === 2) {
      return {
        id: "ent-0003",
        name: "Trần Hoàng Long (Ngừng)",
        code: "ENT-0003",
        phone: "0909 555 666",
        group: "alpha",
        inactive: true,
      };
    }
    if (i === 3) {
      return {
        id: "ent-0004",
        name: "Công ty TNHH Thương Mại & Dịch Vụ Quốc Tế Sao Việt Nam",
        code: "ENT-0004",
        phone: "024 3888 9999",
        group: "beta",
      };
    }
    return {
      id: `ent-${num}`,
      name: `Hồ sơ mẫu ${num}`,
      code: `ENT-${num}`,
      phone: `0912 ${num.slice(0, 3)} ${num.slice(1)}`,
      group: i % 3 === 0 ? "beta" : "alpha",
    };
  },
);

const OUTSIDE_ENTITY: FixtureEntity = {
  id: "ent-outside-9999",
  name: "Lê Minh Ngoài Trang",
  code: "EXT-9999",
  phone: "0977 999 000",
  group: "beta",
};

function RichComboboxHarness({
  idPrefix,
  initialSelected = null,
  autoFocus = false,
}: {
  idPrefix: string;
  initialSelected?: FixtureEntity | null;
  autoFocus?: boolean;
}) {
  const [selected, setSelected] = useState<FixtureEntity | null>(
    initialSelected,
  );
  const [open, setOpen] = useState(false);
  const [searchValue, setSearchValue] = useState("");
  const [groupFilter, setGroupFilter] = useState<"all" | "alpha" | "beta">(
    "all",
  );
  const [disabled, setDisabled] = useState(false);
  const [clearable, setClearable] = useState(true);
  const [size, setSize] = useState<ControlSize>("default");
  const [optionLayout, setOptionLayout] = useState<
    "rich2" | "rich3" | "long" | "plain"
  >("rich2");
  const [failInitial, setFailInitial] = useState(false);
  const [failLoadMore, setFailLoadMore] = useState(false);
  const [delayMs] = useState(40);
  const [staleDelayOnFirst, setStaleDelayOnFirst] = useState(false);
  const failInitialRef = useRef(false);
  const failLoadMoreRef = useRef(false);
  const staleDelayRef = useRef(false);

  const [items, setItems] = useState<FixtureEntity[]>([]);
  const [total, setTotal] = useState(0);
  const [nextOffset, setNextOffset] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [status, setStatus] = useState<SearchableComboboxStatus>({
    kind: "idle",
  });
  const [pagination, setPagination] = useState<ComboboxPagination | undefined>(
    undefined,
  );
  const [datasetKey, setDatasetKey] = useState("init");
  const [changeCount, setChangeCount] = useState(0);
  const [searchChangeCount, setSearchChangeCount] = useState(0);
  const [openChangeCount, setOpenChangeCount] = useState(0);
  const closedEditQueryRef = useRef<string | null>(null);
  const [loadMoreRequests, setLoadMoreRequests] = useState(0);
  const [pageRequests, setPageRequests] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const generationRef = useRef(0);
  const loadMoreLockRef = useRef(false);
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inflightTimersRef = useRef<Set<ReturnType<typeof setTimeout>>>(
    new Set(),
  );

  function clearAsyncTimers() {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    for (const t of inflightTimersRef.current) clearTimeout(t);
    inflightTimersRef.current.clear();
  }

  function querySource(query: string, group: "all" | "alpha" | "beta") {
    const q = query.trim().toLowerCase();
    const compactQ = q.replace(/\s+/g, "");
    return DATASET.filter((row) => {
      if (group !== "all" && row.group !== group) return false;
      if (!q) return true;
      return (
        row.name.toLowerCase().includes(q) ||
        row.code.toLowerCase().includes(q) ||
        row.phone.toLowerCase().includes(q) ||
        row.phone.replace(/\s+/g, "").includes(compactQ)
      );
    });
  }

  function fetchPage(
    gen: number,
    query: string,
    group: "all" | "alpha" | "beta",
    offset: number,
    isAppend: boolean,
  ) {
    const shouldSlowDown =
      staleDelayRef.current && offset === 0 && query === "99";
    const wait = shouldSlowDown ? 450 : delayMs;
    if (isAppend) {
      setLoadMoreRequests((c) => c + 1);
      setPagination({ kind: "loading-more", total });
    } else {
      setPageRequests((c) => c + 1);
      setStatus({ kind: "loading" });
      setPagination(undefined);
    }

    const timer = setTimeout(() => {
      inflightTimersRef.current.delete(timer);
      if (gen !== generationRef.current) {
        if (isAppend) loadMoreLockRef.current = false;
        return;
      }

      if (!isAppend && failInitialRef.current) {
        setItems([]);
        setStatus({
          kind: "error",
          message: "Không thể tải danh sách dữ liệu.",
          onRetry: () => {
            failInitialRef.current = false;
            setFailInitial(false);
            generationRef.current += 1;
            const retryGen = generationRef.current;
            fetchPage(retryGen, query, group, 0, false);
          },
        });
        setPagination(undefined);
        return;
      }

      if (isAppend && failLoadMoreRef.current) {
        loadMoreLockRef.current = false;
        setPagination({
          kind: "load-more-error",
          total,
          message: "Lỗi tải thêm dữ liệu",
          onRetry: () => {
            failLoadMoreRef.current = false;
            setFailLoadMore(false);
            if (loadMoreLockRef.current) return;
            loadMoreLockRef.current = true;
            fetchPage(generationRef.current, query, group, offset, true);
          },
        });
        return;
      }

      const matched = querySource(query, group);
      const slice = matched.slice(offset, offset + PAGE_SIZE);
      const nextMore = offset + slice.length < matched.length;
      const nextOff = offset + slice.length;

      setTotal(matched.length);
      setNextOffset(nextOff);
      setHasMore(nextMore);

      if (isAppend) {
        setItems((prev) => {
          const seen = new Set(prev.map((x) => x.id));
          const appended = slice.filter((x) => !seen.has(x.id));
          if (appended.length === 0) {
            return prev;
          }
          return [...prev, ...appended];
        });
        loadMoreLockRef.current = false;
      } else {
        setItems(slice);
      }

      if (matched.length === 0) {
        setStatus({
          kind: "empty",
          message: "Không tìm thấy bản ghi phù hợp",
        });
        setPagination({ kind: "complete", total: 0 });
      } else {
        setStatus({ kind: "ready" });
        setPagination(
          nextMore
            ? {
                kind: "has-more",
                total: matched.length,
                onLoadMore: () => handleLoadMore(query, group, nextOff),
              }
            : { kind: "complete", total: matched.length },
        );
      }
    }, wait);
    inflightTimersRef.current.add(timer);
  }

  function handleLoadMore(
    query: string,
    group: "all" | "alpha" | "beta",
    offset: number,
  ) {
    if (loadMoreLockRef.current || !open || disabled) return;
    loadMoreLockRef.current = true;
    fetchPage(generationRef.current, query, group, offset, true);
  }

  function startNewQuery(
    nextQuery: string,
    nextGroup: "all" | "alpha" | "beta",
    immediate: boolean,
  ) {
    clearAsyncTimers();
    generationRef.current += 1;
    loadMoreLockRef.current = false;
    const gen = generationRef.current;
    const nextKey = `${idPrefix}|q=${nextQuery}|g=${nextGroup}|gen=${gen}`;
    setDatasetKey(nextKey);
    setItems([]);
    setNextOffset(0);
    setHasMore(false);

    if (immediate) {
      fetchPage(gen, nextQuery, nextGroup, 0, false);
    } else {
      setStatus({ kind: "loading" });
      setPagination(undefined);
      debounceTimerRef.current = setTimeout(() => {
        fetchPage(gen, nextQuery, nextGroup, 0, false);
      }, 300);
    }
  }

  useEffect(() => clearAsyncTimers, []);

  // Keep latest closure onLoadMore fresh after append
  const effectivePagination: ComboboxPagination | undefined =
    pagination?.kind === "has-more"
      ? {
          kind: "has-more",
          total,
          onLoadMore: () =>
            handleLoadMore(searchValue, groupFilter, nextOffset),
        }
      : pagination;

  return (
    <section
      data-harness={idPrefix}
      style={{
        display: "flex",
        flexDirection: "column",
        gap: 12,
        padding: 16,
        background: "#fff",
        border: "1px solid #e2e8f0",
        borderRadius: 12,
        maxWidth: 460,
      }}
    >
      <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
        <button
          type="button"
          data-filter-btn={`${idPrefix}-all`}
          onClick={() => {
            setGroupFilter("all");
            if (open) startNewQuery(searchValue, "all", true);
          }}
        >
          Filter: All ({groupFilter})
        </button>
        <button
          type="button"
          data-filter-btn={`${idPrefix}-beta`}
          onClick={() => {
            setGroupFilter("beta");
            if (open) startNewQuery(searchValue, "beta", true);
          }}
        >
          Filter: Beta
        </button>
        <button
          type="button"
          data-toggle-disabled={idPrefix}
          onClick={() => setDisabled((v) => !v)}
        >
          {disabled ? "Enable" : "Disable"}
        </button>
        <button
          type="button"
          data-toggle-fail-initial={idPrefix}
          onClick={() => {
            const next = !failInitialRef.current;
            failInitialRef.current = next;
            setFailInitial(next);
            if (open) startNewQuery(searchValue, groupFilter, true);
          }}
        >
          FailInitial:{String(failInitial)}
        </button>
        <button
          type="button"
          data-toggle-fail-more={idPrefix}
          onClick={() => {
            const next = !failLoadMoreRef.current;
            failLoadMoreRef.current = next;
            setFailLoadMore(next);
          }}
        >
          FailMore:{String(failLoadMore)}
        </button>
        <button
          type="button"
          data-toggle-stale={idPrefix}
          onClick={() => {
            const next = !staleDelayRef.current;
            staleDelayRef.current = next;
            setStaleDelayOnFirst(next);
          }}
        >
          StaleMode:{String(staleDelayOnFirst)}
        </button>
        <button
          type="button"
          data-set-outside={idPrefix}
          onClick={() => setSelected(OUTSIDE_ENTITY)}
        >
          SetOutsideSelected
        </button>
        <button
          type="button"
          data-refresh-selected={idPrefix}
          onClick={() =>
            setSelected((item) =>
              item
                ? { ...item, name: "Hồ sơ đã cập nhật", inactive: true }
                : item,
            )
          }
        >
          RefreshSelected
        </button>
        <button
          type="button"
          data-reset-null={idPrefix}
          onClick={() => {
            setSelected(null);
            setSearchValue("");
          }}
        >
          ResetExternalNull
        </button>
        <button
          type="button"
          data-toggle-clearable={idPrefix}
          onClick={() => setClearable((c) => !c)}
        >
          Clearable:{String(clearable)}
        </button>
        <button
          type="button"
          data-focus-via-ref={idPrefix}
          onClick={() => inputRef.current?.focus()}
        >
          FocusViaRef
        </button>
        {(["default", "medium", "large"] as const).map((s) => (
          <button
            key={s}
            type="button"
            data-size-btn={`${idPrefix}-${s}`}
            onClick={() => setSize(s)}
          >
            {s}
          </button>
        ))}
        {(["rich2", "rich3", "long", "plain"] as const).map((m) => (
          <button
            key={m}
            type="button"
            data-layout-btn={`${idPrefix}-${m}`}
            onClick={() => setOptionLayout(m)}
          >
            {m}
          </button>
        ))}
      </div>

      <SearchableCombobox<FixtureEntity>
        id={`${idPrefix}-input`}
        name={`${idPrefix}-field`}
        inputRef={inputRef}
        autoFocus={autoFocus}
        aria-describedby={`${idPrefix}-help`}
        label={`Tìm kiếm mục (${idPrefix})`}
        placeholder="Tìm theo tên, mã hoặc số điện thoại..."
        items={items}
        value={selected}
        onChange={(next) => {
          setSelected(next);
          setChangeCount((c) => c + 1);
          setSearchValue("");
        }}
        searchValue={searchValue}
        onSearchChange={(q) => {
          setSearchValue(q);
          setSearchChangeCount((c) => c + 1);
          if (open) {
            startNewQuery(q, groupFilter, false);
          } else {
            closedEditQueryRef.current = q;
          }
        }}
        open={open}
        onOpenChange={(nextOpen) => {
          setOpen(nextOpen);
          setOpenChangeCount((c) => c + 1);
          if (nextOpen) {
            const query = closedEditQueryRef.current ?? searchValue;
            closedEditQueryRef.current = null;
            startNewQuery(query, groupFilter, true);
          } else {
            clearAsyncTimers();
            loadMoreLockRef.current = false;
            setSearchValue("");
          }
        }}
        getItemKey={(item) => item.id}
        getItemLabel={(item) => item.name}
        isItemDisabled={(item) => Boolean(item.inactive)}
        status={status}
        pagination={effectivePagination}
        datasetKey={datasetKey}
        disabled={disabled}
        required
        clearable={clearable}
        size={size}
        renderSelected={(item) => (
          <div style={{ width: "100%", minWidth: 0 }}>
            <div
              data-selected-presentation={idPrefix}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 8,
                minWidth: 0,
                width: "100%",
              }}
            >
              <span
                style={{
                  width: 20,
                  height: 20,
                  borderRadius: 9999,
                  background: "#172B4D",
                  color: "#fff",
                  fontSize: 9.5,
                  fontWeight: 700,
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  flexShrink: 0,
                }}
              >
                {getInitials(item.name)}
              </span>
              <span
                style={{
                  fontSize: 12,
                  fontWeight: 600,
                  color: "#172B4D",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap",
                }}
              >
                {item.name}
              </span>
              <span
                style={{
                  fontSize: 11,
                  fontFamily: "monospace",
                  color: "#64748B",
                  flexShrink: 0,
                }}
              >
                ({item.code})
              </span>
            </div>
            {optionLayout === "rich3" && (
              <div
                data-selected-details={idPrefix}
                style={{ lineHeight: "20px" }}
              >
                <div>{item.phone}</div>
                <div>
                  {item.inactive ? "Ngừng hoạt động" : "Đang hoạt động"}
                </div>
              </div>
            )}
          </div>
        )}
        renderItem={
          optionLayout === "plain"
            ? undefined
            : (item, state: ComboboxOptionState) => {
                if (optionLayout === "rich3") {
                  return (
                    <div
                      data-rich3-item={item.id}
                      data-option-state-id={item.id}
                      data-option-state={JSON.stringify(state)}
                      style={{
                        display: "flex",
                        alignItems: "flex-start",
                        gap: 10,
                        minWidth: 0,
                      }}
                    >
                      <span
                        data-option-avatar={item.id}
                        style={{
                          width: 28,
                          height: 28,
                          borderRadius: 9999,
                          background: state.selected
                            ? "#F58A24"
                            : "var(--color-surface-subtle)",
                          color: state.selected ? "#fff" : "#172B4D",
                          fontSize: 11,
                          fontWeight: 700,
                          display: "inline-flex",
                          alignItems: "center",
                          justifyContent: "center",
                          flexShrink: 0,
                        }}
                      >
                        {getInitials(item.name)}
                      </span>
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 6,
                            minWidth: 0,
                          }}
                        >
                          <span
                            style={{
                              fontSize: 12,
                              fontWeight: 600,
                              color: state.selected ? "#F58A24" : "#172B4D",
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                              whiteSpace: "nowrap",
                            }}
                          >
                            {item.name}
                          </span>
                          <span
                            style={{
                              fontSize: 10,
                              fontWeight: 600,
                              padding: "1px 6px",
                              borderRadius: 4,
                              background: "#F1F5F9",
                              color: "#475569",
                              flexShrink: 0,
                            }}
                          >
                            {item.inactive ? "Tạm khóa" : "Hoạt động"}
                          </span>
                        </div>
                        <div
                          style={{
                            fontSize: 11,
                            color: "#64748B",
                            fontFamily: "monospace",
                            marginTop: 2,
                          }}
                        >
                          {item.code} · {item.phone}
                        </div>
                        <div
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 4,
                            fontSize: 11,
                            color: "#475569",
                            marginTop: 2,
                          }}
                        >
                          <MapPin size={12} aria-hidden="true" />
                          <span>
                            Khu vực nhận hàng nhóm {item.group} · Hà Nội
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                }

                if (optionLayout === "long") {
                  return (
                    <div
                      data-long-item={item.id}
                      data-option-state-id={item.id}
                      data-option-state={JSON.stringify(state)}
                      style={{
                        display: "flex",
                        alignItems: "flex-start",
                        gap: 10,
                        minWidth: 0,
                      }}
                    >
                      <span
                        data-option-avatar={item.id}
                        style={{
                          width: 28,
                          height: 28,
                          borderRadius: 9999,
                          background: state.selected
                            ? "#F58A24"
                            : "var(--color-surface-subtle)",
                          color: state.selected ? "#fff" : "#172B4D",
                          fontSize: 11,
                          fontWeight: 700,
                          display: "inline-flex",
                          alignItems: "center",
                          justifyContent: "center",
                          flexShrink: 0,
                        }}
                      >
                        {getInitials(item.name)}
                      </span>
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div
                          style={{
                            fontSize: 12,
                            fontWeight: 600,
                            color: state.selected ? "#F58A24" : "#172B4D",
                            whiteSpace: "normal",
                            wordBreak: "break-word",
                          }}
                        >
                          {item.name} — Công ty TNHH Thương mại & Logistics Quốc
                          tế Mở rộng Nhiều Dòng Dài
                        </div>
                        <div
                          style={{
                            fontSize: 11,
                            color: "#64748B",
                            fontFamily: "monospace",
                            marginTop: 2,
                            whiteSpace: "normal",
                            wordBreak: "break-word",
                          }}
                        >
                          {item.code} · {item.phone} ·
                          chi-nhanh-mien-bac-kho-trung-chuyen-01
                        </div>
                      </div>
                    </div>
                  );
                }

                return (
                  <div
                    data-rich2-item={item.id}
                    data-option-state-id={item.id}
                    data-option-state={JSON.stringify(state)}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 10,
                      minWidth: 0,
                    }}
                  >
                    <span
                      data-option-avatar={item.id}
                      style={{
                        width: 28,
                        height: 28,
                        borderRadius: 9999,
                        background: state.selected
                          ? "#F58A24"
                          : "var(--color-surface-subtle)",
                        color: state.selected ? "#fff" : "#172B4D",
                        fontSize: 11,
                        fontWeight: 700,
                        display: "inline-flex",
                        alignItems: "center",
                        justifyContent: "center",
                        flexShrink: 0,
                      }}
                    >
                      {getInitials(item.name)}
                    </span>
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 6,
                          minWidth: 0,
                        }}
                      >
                        <span
                          style={{
                            fontSize: 12,
                            fontWeight: 600,
                            color: state.selected
                              ? "#F58A24"
                              : state.highlighted
                                ? "var(--color-primary-strong)"
                                : "#172B4D",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                          }}
                        >
                          {item.name}
                        </span>
                        {item.inactive && (
                          <span
                            style={{
                              fontSize: 10,
                              fontWeight: 500,
                              padding: "1px 6px",
                              borderRadius: 4,
                              background: "#F1F5F9",
                              color: "#475569",
                              border: "1px solid #E2E8F0",
                              flexShrink: 0,
                            }}
                          >
                            Ngừng HĐ
                          </span>
                        )}
                      </div>
                      <div
                        style={{
                          fontSize: 11,
                          color: "#64748B",
                          fontFamily: "monospace",
                        }}
                      >
                        {item.code} · {item.phone}
                      </div>
                    </div>
                  </div>
                );
              }
        }
      />

      <p
        id={`${idPrefix}-help`}
        style={{ margin: 0, fontSize: 12, color: "#64748B" }}
      >
        Mô tả trợ giúp chọn mục ({idPrefix})
      </p>

      <output
        data-state={idPrefix}
        style={{ fontSize: 11, wordBreak: "break-word", color: "#475569" }}
      >
        {JSON.stringify({
          selectedId: selected?.id ?? null,
          selectedName: selected?.name ?? null,
          searchValue,
          open,
          clearable,
          loadedCount: items.length,
          total,
          hasMore,
          statusKind: status.kind,
          paginationKind: effectivePagination?.kind ?? null,
          changeCount,
          searchChangeCount,
          openChangeCount,
          loadMoreRequests,
          pageRequests,
        })}
      </output>
    </section>
  );
}

function SimpleFormCombobox() {
  const [val, setVal] = useState<FixtureEntity | null>(null);
  const [changeCount, setChangeCount] = useState(0);
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(false);
  const [plainSize, setPlainSize] = useState<ControlSize>("default");
  const [submits, setSubmits] = useState(0);
  const [lastFormValue, setLastFormValue] = useState<string | null>(null);

  const visible = DATASET.slice(0, 12).filter(
    (item) =>
      !search.trim() ||
      item.name.toLowerCase().includes(search.toLowerCase()) ||
      item.code.toLowerCase().includes(search.toLowerCase()),
  );

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setSubmits((s) => s + 1);
    setLastFormValue(String(fd.get("plainEntity") ?? ""));
  }

  return (
    <form
      data-form-harness
      onSubmit={handleSubmit}
      style={{
        display: "flex",
        flexDirection: "column",
        gap: 12,
        padding: 16,
        background: "#fff",
        border: "1px solid #e2e8f0",
        borderRadius: 12,
        maxWidth: 460,
      }}
    >
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
        {(["default", "medium", "large"] as const).map((s) => (
          <button
            key={s}
            type="button"
            data-plain-size-btn={s}
            onClick={() => setPlainSize(s)}
          >
            plain-{s}
          </button>
        ))}
      </div>
      <SearchableCombobox<FixtureEntity>
        id="plain-combobox-input"
        name="plainEntity"
        label="Combobox chuẩn trong Form"
        placeholder="Chọn hồ sơ..."
        items={visible}
        value={val}
        onChange={(next) => {
          setVal(next);
          setChangeCount((c) => c + 1);
          setSearch("");
        }}
        searchValue={search}
        onSearchChange={setSearch}
        open={open}
        onOpenChange={setOpen}
        getItemKey={(i) => i.id}
        getItemLabel={(i) => i.name}
        isItemDisabled={(i) => Boolean(i.inactive)}
        status={
          visible.length === 0
            ? { kind: "empty", message: "Trống" }
            : { kind: "ready" }
        }
        pagination={{ kind: "complete", total: visible.length }}
        datasetKey={`plain|${search}`}
        size={plainSize}
      />
      <Button type="submit" data-form-submit>
        Gửi Form
      </Button>
      <output data-form-state>
        {JSON.stringify({
          selectedId: val?.id ?? null,
          changeCount,
          search,
          submits,
          lastFormValue,
        })}
      </output>
    </form>
  );
}

function FlipComboboxHarness() {
  const [val, setVal] = useState<FixtureEntity | null>(null);
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(false);
  return (
    <div
      data-flip-harness
      style={{
        marginTop: 520,
        maxWidth: 460,
        padding: 16,
        background: "#fff",
        border: "1px solid #e2e8f0",
        borderRadius: 12,
      }}
    >
      <SearchableCombobox<FixtureEntity>
        id="flip-combobox-input"
        label="Combobox kiểm tra Flip"
        placeholder="Mở gần cuối màn hình..."
        items={DATASET.slice(0, 10)}
        value={val}
        onChange={setVal}
        searchValue={search}
        onSearchChange={setSearch}
        open={open}
        onOpenChange={setOpen}
        getItemKey={(i) => i.id}
        getItemLabel={(i) => i.name}
        status={{ kind: "ready" }}
        pagination={{ kind: "complete", total: 10 }}
        datasetKey="flip"
      />
    </div>
  );
}

function App() {
  const [modalOpen, setModalOpen] = useState(false);
  return (
    <main style={{ display: "grid", gap: 20, maxWidth: 960, margin: "0 auto" }}>
      <h1>Shared SearchableCombobox Fixture</h1>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 16 }}>
        <RichComboboxHarness idPrefix="primary" />
        <SimpleFormCombobox />
      </div>

      <div>
        <Button data-open-overlay onClick={() => setModalOpen(true)}>
          Mở Shared Overlay
        </Button>
        <output data-overlay-open>{String(modalOpen)}</output>
      </div>

      <Overlay
        open={modalOpen}
        onDismiss={() => setModalOpen(false)}
        label="Modal kiểm tra SearchableCombobox"
      >
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <h2 style={{ margin: 0 }}>Kiểm tra trong Shared Overlay</h2>
          <RichComboboxHarness idPrefix="modal" autoFocus />
          <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
            <Button
              variant="secondary"
              data-close-overlay
              onClick={() => setModalOpen(false)}
            >
              Đóng modal
            </Button>
          </div>
        </div>
      </Overlay>

      <FlipComboboxHarness />
    </main>
  );
}

function PopupActionHarness({ params }: { params: URLSearchParams }) {
  const scenario = params.get("scenario");
  const inOverlay = params.get("overlay") === "1";
  const [modalOpen, setModalOpen] = useState(false);
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<FixtureEntity | null>(
    OUTSIDE_ENTITY,
  );
  const [calls, setCalls] = useState(0);
  const [submits, setSubmits] = useState(0);
  const [selections, setSelections] = useState(0);
  const activate = () => setCalls((count) => count + 1);

  let status: SearchableComboboxStatus = { kind: "ready" };
  let pagination: ComboboxPagination | undefined;
  if (scenario === "initial") {
    status = calls
      ? { kind: "loading" }
      : {
          kind: "error",
          message: "Không thể tải danh sách",
          onRetry: activate,
        };
  } else if (scenario === "load" || scenario === "retry") {
    if (calls) pagination = { kind: "loading-more" };
    else if (scenario === "load")
      pagination = { kind: "has-more", onLoadMore: activate };
    else
      pagination = {
        kind: "load-more-error",
        message: `Không thể tải thêm: ${"Dulieutamthoikhongkhaidung".repeat(4)}`,
        onRetry: activate,
      };
  }

  const form = (
    <form
      data-popup-action-form
      style={{
        display: "grid",
        gap: 8,
        maxWidth: params.get("narrow") ? 240 : 380,
      }}
      onSubmit={(event) => {
        event.preventDefault();
        setSubmits((count) => count + 1);
      }}
    >
      <Button id="action-prev">Trường trước</Button>
      <SearchableCombobox
        id="action-input"
        name="choice"
        label="Hồ sơ"
        items={scenario === "initial" ? [] : DATASET.slice(0, 20)}
        value={selected}
        onChange={(next) => {
          setSelected(next);
          setSelections((count) => count + 1);
        }}
        searchValue={search}
        onSearchChange={setSearch}
        open={open}
        onOpenChange={setOpen}
        getItemKey={(item) => item.id}
        getItemLabel={(item) => item.name}
        status={status}
        pagination={pagination}
        datasetKey="action-review"
      />
      <Button id="action-next" type="submit">
        Gửi biểu mẫu
      </Button>
      <output hidden data-popup-action-state>
        {JSON.stringify({
          calls,
          submits,
          selections,
          value: selected?.id,
          open,
        })}
      </output>
    </form>
  );

  if (!inOverlay) return <main>{form}</main>;
  return (
    <>
      <Button id="action-launch" onClick={() => setModalOpen(true)}>
        Mở biểu mẫu
      </Button>
      <Overlay
        open={modalOpen}
        onDismiss={() => setModalOpen(false)}
        label="Kiểm tra thao tác"
      >
        {form}
      </Overlay>
    </>
  );
}

const el = document.getElementById("fixture-root");
if (el) {
  const params = new URLSearchParams(window.location.search);
  const mode = params.get("mode");
  const root = createRoot(el);
  if (mode === "reference")
    root.render(<SearchableComboboxReference params={params} />);
  else if (mode === "popup-actions")
    root.render(<PopupActionHarness params={params} />);
  else root.render(<App />);
}
