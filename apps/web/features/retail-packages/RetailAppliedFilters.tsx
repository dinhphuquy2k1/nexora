import {
  chipLabel,
  retainedLabels,
  type CustomerLabels,
} from "./filter-display.ts";
import { useLayoutEffect, useRef, useState } from "react";
import { Button, Overlay } from "@nexora/ui";
import { Bookmark, Filter, Link2, Link2Off, Pencil, X } from "lucide-react";
import { getCurrentSessionEpoch } from "../../lib/api/workspace-auth.ts";
import { STATUS_TABS } from "./columns.ts";
import { filterFields, isSet, type FilterCondition } from "./filters.ts";
import {
  applySavedFilters,
  areSavedConfigurationsEqual,
  savedConfiguration,
  setLinkage,
} from "./query.ts";
import {
  detectContradictions,
  type FilterWarning,
} from "./filter-contradictions.ts";
import { previewFilter } from "./filter-validation.ts";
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
  const [labels, setLabels] = useState<CustomerLabels>(() => new Map());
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
    setLabels(new Map());
    setEditor(null);
    setSaved(null);
    setSavedOpen(false);
    setActiveSaved(null);
    setConfirmation(null);
  }
  const currentLabels =
    filterEpoch === epoch
      ? retainedLabels(query.filters, labels)
      : new Map<string, never>();
  if (filterEpoch === epoch && currentLabels.size !== labels.size)
    setLabels(currentLabels);
  const configuration = savedConfiguration(query);
  const dirty =
    activeSaved !== null &&
    !areSavedConfigurationsEqual(activeSaved.configuration, configuration);
  function commitCondition(
    condition: FilterCondition,
    intent: FilterEditorIntent,
    draftLabels: CustomerLabels,
  ) {
    if (epoch !== getCurrentSessionEpoch()) return false;
    const current = readQuery();
    const result = previewFilter(current, condition, intent);
    if (!result.ok) return false;
    if (result.confirm) {
      setConfirmation({ before: current, after: result.query });
      return false;
    }
    if (!apply(result.query)) return false;
    if (condition.field === "customerId") {
      setLabels(
        retainedLabels(
          result.query.filters,
          new Map([...currentLabels, ...draftLabels]),
        ),
      );
    }
    return true;
  }
  function validateCondition(
    condition: FilterCondition,
    intent: FilterEditorIntent,
  ) {
    const result = previewFilter(readQuery(), condition, intent);
    return result.ok ? undefined : result.issue;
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
    labels: currentLabels,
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
function warningMessage({
  field,
  code,
  preview,
  conditionIndexes,
}: FilterWarning) {
  const label = filterFields[field].label;
  const positions = conditionIndexes.map((i) => i + 1).join(", ");
  const reason = {
    missing: "Không thể vừa thiếu dữ liệu vừa có giá trị.",
    currency: "Các điều kiện yêu cầu những loại tiền tệ khác nhau.",
    range: "Không có giá trị nào thỏa mãn tất cả các giới hạn.",
    dates: "Không có ngày nào thỏa mãn tất cả điều kiện.",
    set: "Không còn giá trị chung sau khi áp dụng các điều kiện.",
    opposite: "Cùng một giá trị vừa được yêu cầu vừa bị loại trừ.",
  }[code];
  const note = preview ? " Đây là ước tính theo ngày hiện tại ở Việt Nam." : "";
  return `${label} (điều kiện ${positions}). ${reason}${note}`;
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
            const label = chipLabel(condition, controls.labels);
            const description = isSet(condition.operator)
              ? label + " (điều kiện " + (index + 1) + ")"
              : label;
            const showFullValue =
              condition.field === "weightKg" ||
              condition.field === "freightUnitPrice" ||
              condition.operator === "between";
            // Keep the action at this position mounted when its condition changes.
            return (
              <span className={styles.chip} key={index}>
                <span
                  title={label}
                  className={showFullValue ? styles.fullValue : undefined}
                >
                  {label}
                </span>
                <Button
                  presentation="compact"
                  compactSize="small"
                  aria-label={`Sửa ${description}`}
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
                  aria-label={`Xóa ${description}`}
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
      {detectContradictions(query.filters, new Date()).map((warning) => (
        <p key={warning.field} className={styles.hint} role="status">
          {warningMessage(warning)}
        </p>
      ))}
    </div>
  );
}

export function useFilterDialogFocus(open: boolean) {
  // Capture before Overlay.showModal(). Removing a mounted native dialog
  // can otherwise leave focus on the document instead of its opener.
  const opener = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => {
    if (open) {
      opener.current =
        document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null;
    } else {
      if (
        opener.current?.isConnected &&
        document.activeElement === document.body
      )
        opener.current.focus();
      opener.current = null;
    }
  }, [open]);
}

export function RetailLinkageConfirmation({
  controls,
}: {
  controls: Controls;
}) {
  useFilterDialogFocus(Boolean(controls.confirmation));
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
