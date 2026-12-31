import { ShipmentSearchOperator as Op } from "@nexora/shared/shipment";
import { chipLabel } from "./filter-display.ts";
import { useLayoutEffect, useRef, useState } from "react";
import { Button, Overlay } from "@nexora/ui";
import {
  TriangleAlert,
  Bookmark,
  Filter,
  Link2,
  Link2Off,
  Pencil,
  X,
} from "lucide-react";
import { STATUS_TABS } from "./columns.ts";
import { filterFields, isSet } from "./filters.ts";
import type { FilterWarning } from "./filter-contradictions.ts";
import type { useRetailFilters } from "./useRetailFilters.ts";
import type { RetailQuery } from "./types.ts";
import styles from "./retail-filters.module.css";

type Controls = ReturnType<typeof useRetailFilters>;
function warningTitle({ field, conditionIndexes }: FilterWarning) {
  const label = filterFields[field].label.toLocaleLowerCase("vi");
  if (conditionIndexes.length === 1)
    return `Điều kiện ${label} không thể thỏa mãn`;
  return `${conditionIndexes.length === 2 ? "Hai" : "Các"} điều kiện ${label} không thể cùng đúng`;
}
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
  warnings,
  focusFilter,
  feedback,
}: {
  query: RetailQuery;
  controls: Controls;
  warnings: readonly FilterWarning[];
  focusFilter: () => void;
  feedback: { count?: number; loading: boolean; failed: boolean };
}) {
  const previousEdit = useRef<HTMLButtonElement>(null);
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
                      operator: Op.EQ,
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
              condition.operator === Op.BETWEEN;
            // Keep the action at this position mounted when its condition changes.
            return (
              <span className={styles.clause} key={index}>
                {index > 0 && <strong className={styles.hint}>VÀ</strong>}
                <span className={styles.chip}>
                  <span
                    title={label}
                    className={showFullValue ? styles.fullValue : undefined}
                  >
                    {label}
                  </span>
                  <Button
                    presentation="compact"
                    compactSize="small"
                    ref={
                      index === query.filters.length - 2
                        ? previousEdit
                        : undefined
                    }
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
                    onClick={() => {
                      // Only the actual tail loses its position-keyed button.
                      if (
                        !controls.clearFilter(index) ||
                        index !== query.filters.length - 1
                      )
                        return;
                      if (previousEdit.current) previousEdit.current.focus();
                      else focusFilter();
                    }}
                  >
                    <X size={12} />
                  </Button>
                </span>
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
              variant="secondary"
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
      {warnings.map((warning) => (
        <p key={warning.field} className={styles.warning} role="status">
          <TriangleAlert size={16} aria-hidden="true" />
          <span>
            <strong>{warningTitle(warning)}</strong>
            {warningMessage(warning)}
          </span>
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
