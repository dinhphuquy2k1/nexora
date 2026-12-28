import { useState } from "react";
import { Button, Overlay } from "@nexora/ui";
import { Bookmark, Filter, Link2, Link2Off, Pencil, X } from "lucide-react";
import { getCurrentSessionEpoch } from "../../lib/api/workspace-auth.ts";
import { STATUS_TABS } from "./columns.ts";
import {
  conditionsContradict,
  filterIdentity,
  filterLimitsError,
  filterSummary,
  type FilterCondition,
} from "./filters.ts";
import {
  applyFilter,
  applySavedFilters,
  areSavedConfigurationsEqual,
  savedConfiguration,
  setLinkage,
} from "./query.ts";
import type { FilterEditorIntent } from "./RetailFilterPopover.tsx";
import type { SavedIntent } from "./RetailSavedFilters.tsx";
import type { SavedFilter } from "./saved-filter-api.ts";
import type { RetailQuery } from "./types.ts";
import styles from "./retail-filters.module.css";

export function useRetailFilters(
  query: RetailQuery,
  readQuery: () => RetailQuery,
  apply: (query: RetailQuery) => boolean,
) {
  const [editor, setEditor] = useState<FilterEditorIntent | null>(null);
  const [saved, setSaved] = useState<SavedIntent | null>(null);
  const [savedOpen, setSavedOpen] = useState(false);
  const [activeSaved, setActiveSaved] = useState<SavedFilter | null>(null);
  const [confirmation, setConfirmation] = useState<{
    before: RetailQuery;
    after: RetailQuery;
  } | null>(null);
  // The page can stay mounted while the Workspace changes. Reset before
  // rendering children so a new dialog never receives the previous intent.
  const epoch = getCurrentSessionEpoch();
  const [filterEpoch, setFilterEpoch] = useState(epoch);
  if (filterEpoch !== epoch) {
    setFilterEpoch(epoch);
    setEditor(null);
    setSaved(null);
    setSavedOpen(false);
    setActiveSaved(null);
    setConfirmation(null);
  }
  const configuration = savedConfiguration(query);
  const dirty =
    activeSaved !== null &&
    !areSavedConfigurationsEqual(activeSaved.configuration, configuration);
  function commitCondition(
    condition: FilterCondition,
    intent: FilterEditorIntent,
  ) {
    const current = readQuery();
    const error = validateCondition(condition, intent);
    if (error) return false;
    const previous =
      intent.index === -1 ? { ...current, quickFilter: undefined } : current;
    const unlinked = condition.field === "hasCustomer" && !condition.value;
    if (
      unlinked &&
      previous.filters.some(({ field }) => field === "customerId")
    ) {
      setConfirmation({
        before: current,
        after: applyFilter(
          previous,
          condition,
          intent.index === -1 ? undefined : intent.index,
          true,
        ),
      });
      return false;
    }
    return apply(
      applyFilter(
        previous,
        condition,
        intent.index === -1 ? undefined : intent.index,
      ),
    );
  }
  function validateCondition(
    condition: FilterCondition,
    intent: FilterEditorIntent,
  ) {
    const current = readQuery();
    if (intent.index !== undefined && intent.index >= 0) {
      const old = current.filters[intent.index];
      if (
        !old ||
        !intent.condition ||
        filterIdentity(old) !== filterIdentity(intent.condition)
      )
        return "Điều kiện đang sửa đã thay đổi. Hãy mở lại trình sửa.";
    }
    if (
      condition.field === "customerId" &&
      condition.operator === "notIn" &&
      current.quickFilter === "unlinked" &&
      intent.index !== -1
    )
      return "Hãy bỏ trạng thái Chưa liên kết trước khi áp dụng điều kiện này.";
    return filterLimitsError(
      applyFilter(
        current,
        condition,
        intent.index === -1 ? undefined : intent.index,
      ).filters,
    );
  }
  function toggleUnlinked() {
    const current = readQuery();
    const next = current.quickFilter === "unlinked" ? undefined : "unlinked";
    if (next && current.filters.some(({ field }) => field === "customerId")) {
      setConfirmation({
        before: current,
        after: setLinkage(current, next, true),
      });
    } else apply(setLinkage(current, next));
  }
  function confirmUnlinked() {
    if (
      confirmation &&
      confirmation.before === readQuery() &&
      apply(confirmation.after)
    )
      setEditor(null);
    setConfirmation(null);
  }
  function onApply(record: SavedFilter) {
    const next = applySavedFilters(readQuery(), record.configuration);
    if (!next || !apply(next)) return false;
    setEditor(null);
    setActiveSaved(record);
    return true;
  }
  function onSaved(record: SavedFilter, kind: SavedIntent["kind"]) {
    setActiveSaved((active) =>
      kind === "create" ||
      kind === "update" ||
      (kind === "rename" && active?.id === record.id)
        ? record
        : active,
    );
  }
  function reset() {
    if (
      apply({
        ...readQuery(),
        status: "all",
        search: "",
        quickFilter: undefined,
        filters: [],
        page: 1,
      })
    ) {
      setEditor(null);
      setActiveSaved(null);
    }
  }
  return {
    editor,
    setEditor,
    saved,
    setSaved,
    activeSaved,
    dirty,
    configuration,
    setSavedOpen,
    overlayOpen: Boolean(editor || saved || savedOpen || confirmation),
    confirmation,
    cancelConfirmation: () => setConfirmation(null),
    confirmUnlinked,
    commitCondition,
    validateCondition,
    toggleUnlinked,
    clearSearch: () => apply({ ...readQuery(), search: "", page: 1 }),
    onApply,
    onSaved,
    onRemoved: (id: string) => {
      setActiveSaved((active) => (active?.id === id ? null : active));
    },
    clearFilter: (index: number) => {
      const current = readQuery();
      apply(
        index === -1
          ? setLinkage(current, undefined)
          : {
              ...current,
              filters: current.filters.filter((_, at) => at !== index),
              page: 1,
            },
      );
    },
    reset,
  };
}

type Controls = ReturnType<typeof useRetailFilters>;
function warnOfContradictions(filters: readonly FilterCondition[]): boolean {
  return filters.some((left, index) =>
    filters.slice(index + 1).some((right) => conditionsContradict(left, right)),
  );
}

export function RetailAppliedFilters({
  query,
  controls,
  feedback,
}: {
  query: RetailQuery;
  controls: Controls;
  feedback: { count?: number; loading: boolean; failed: boolean };
}) {
  const [expanded, setExpanded] = useState(false);
  const visible = query.filters.slice(0, expanded ? query.filters.length : 3);
  const linkage = query.quickFilter;
  const activeTab = STATUS_TABS.find((tab) => tab.key === query.status);
  if (
    !visible.length &&
    !linkage &&
    !query.search &&
    query.status === "all" &&
    !controls.activeSaved
  )
    return null;
  return (
    <div
      className={styles.activeBar}
      role="group"
      aria-label="Bộ lọc đang áp dụng"
    >
      <div className={styles.appliedRow}>
        <div className={styles.chips}>
          <span className={styles.iconLabel}>
            <Filter size={14} aria-hidden="true" /> Đang lọc
          </span>
          {query.search && (
            <span className={styles.chip}>
              <span title={query.search}>Tìm: {query.search}</span>
              <Button
                presentation="compact"
                compactSize="small"
                aria-label="Xóa từ khóa tìm kiếm nhanh"
                onClick={controls.clearSearch}
              >
                <X size={12} />
              </Button>
            </span>
          )}
          {query.status !== "all" && activeTab && (
            <span className={styles.chip}>
              <span>Tab: {activeTab.label}</span>
            </span>
          )}
          {linkage && (
            <span className={styles.chip}>
              <span>
                {linkage === "linked" ? (
                  <Link2 size={14} />
                ) : (
                  <Link2Off size={14} />
                )}
                {linkage === "linked" ? "Đã liên kết" : "Chưa liên kết"}
              </span>
              <Button
                presentation="compact"
                aria-label="Sửa trạng thái liên kết"
                onClick={(event) =>
                  controls.setEditor({
                    index: -1,
                    condition: {
                      field: "hasCustomer",
                      operator: "eq",
                      value: linkage === "linked",
                    },
                    trigger: event.currentTarget,
                  })
                }
              >
                <Pencil size={12} />
              </Button>
              <Button
                presentation="compact"
                aria-label="Xóa trạng thái liên kết"
                onClick={() => controls.clearFilter(-1)}
              >
                <X size={12} />
              </Button>
            </span>
          )}
          {visible.map((condition, index) => {
            const label = filterSummary(condition);
            return (
              <span
                className={styles.chip}
                key={`${filterIdentity(condition)}:${index}`}
              >
                <span title={label}>{label}</span>
                <Button
                  presentation="compact"
                  compactSize="small"
                  aria-label={`Sửa ${label}`}
                  onClick={(event) =>
                    controls.setEditor({
                      index,
                      condition,
                      trigger: event.currentTarget,
                    })
                  }
                >
                  <Pencil size={12} />
                </Button>
                <Button
                  presentation="compact"
                  compactSize="small"
                  aria-label={`Xóa ${label}`}
                  onClick={() => controls.clearFilter(index)}
                >
                  <X size={12} />
                </Button>
              </span>
            );
          })}
          {query.filters.length > 3 && (
            <Button
              presentation="inline"
              aria-expanded={expanded}
              onClick={() => setExpanded((value) => !value)}
            >
              {expanded ? "Thu gọn" : `+${query.filters.length - 3} điều kiện`}
            </Button>
          )}
        </div>
        <div className={styles.chips}>
          <span className={styles.hint} role="status">
            {feedback.loading
              ? "Đang cập nhật kết quả…"
              : feedback.failed
                ? "Lỗi tải kết quả tìm kiếm"
                : feedback.count === undefined
                  ? null
                  : `${feedback.count} kiện phù hợp`}
          </span>
          {(query.search || linkage || query.filters.length > 0) && (
            <Button
              presentation="inline"
              onClick={() =>
                controls.setSaved({
                  kind: "create",
                  configuration: controls.configuration,
                })
              }
            >
              <Bookmark size={14} /> Lưu bộ lọc
            </Button>
          )}
          <Button presentation="inline" onClick={controls.reset}>
            Đặt lại tất cả
          </Button>
        </div>
      </div>
      {controls.activeSaved && (
        <div className={styles.chips}>
          <span className={styles.optionChip}>
            <Bookmark size={14} /> {controls.activeSaved.name}
          </span>
          {controls.dirty && (
            <>
              <span className={styles.hint}>Có thay đổi chưa lưu</span>
              <Button
                presentation="inline"
                onClick={() => {
                  const record = controls.activeSaved;
                  if (record)
                    controls.setSaved({
                      kind: "update",
                      record,
                      configuration: controls.configuration,
                    });
                }}
              >
                Cập nhật bộ lọc
              </Button>
            </>
          )}
        </div>
      )}
      {warnOfContradictions(query.filters) && (
        <p className={styles.hint} role="status">
          Một số điều kiện có thể mâu thuẫn. Hãy kiểm tra nếu không có kết quả.
        </p>
      )}
    </div>
  );
}

export function RetailLinkageConfirmation({
  controls,
}: {
  controls: Controls;
}) {
  if (!controls.confirmation) return null;
  return (
    <Overlay
      open
      label="Bật Chưa liên kết"
      className={styles.modal}
      onDismiss={controls.cancelConfirmation}
    >
      <header className={styles.heading}>
        <strong>Bật Chưa liên kết</strong>
      </header>
      <div className={styles.editorBody}>
        <p>
          Thao tác này sẽ bỏ các điều kiện Khách hàng đang áp dụng. Các điều
          kiện khác được giữ lại.
        </p>
      </div>
      <footer className={styles.footer}>
        <Button
          variant="secondary"
          autoFocus
          onClick={controls.cancelConfirmation}
        >
          Hủy
        </Button>
        <Button variant="navy" onClick={controls.confirmUnlinked}>
          Bật Chưa liên kết
        </Button>
      </footer>
    </Overlay>
  );
}
