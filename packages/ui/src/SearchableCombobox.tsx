"use client";

import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type MutableRefObject,
  type ReactNode,
  type Ref,
  type RefCallback,
} from "react";
import {
  Combobox,
  type ComboboxRootChangeEventReason,
} from "@base-ui/react/combobox";
import {
  AlertCircle,
  Check,
  ChevronDown,
  Loader2,
  RefreshCw,
  Search,
  X,
} from "lucide-react";
import { Button, type ControlSize } from "./Controls";
import { useComboboxLoadMore } from "./useComboboxLoadMore";
import styles from "./SearchableCombobox.module.css";

export type SearchableComboboxStatus =
  | { kind: "idle" }
  | { kind: "loading" }
  | { kind: "ready" }
  | { kind: "empty"; message?: string }
  | {
      kind: "error";
      message: string;
      onRetry?: () => void;
    };

export type ComboboxPagination = {
  total?: number;
} & (
  | { kind: "complete" }
  | {
      kind: "has-more";
      onLoadMore: () => void;
    }
  | { kind: "loading-more" }
  | {
      kind: "load-more-error";
      message: string;
      onRetry: () => void;
    }
);

export interface ComboboxOptionState {
  selected: boolean;
  highlighted: boolean;
  disabled: boolean;
}

export interface SearchableComboboxProps<T> {
  label: string;
  placeholder?: string;

  items: readonly T[];

  value: T | null;
  onChange: (value: T | null) => void;

  searchValue: string;
  onSearchChange: (query: string) => void;

  open: boolean;
  onOpenChange: (open: boolean) => void;

  getItemKey: (item: T) => string;
  getItemLabel: (item: T) => string;

  renderItem?: (item: T, state: ComboboxOptionState) => ReactNode;
  renderSelected?: (item: T) => ReactNode;

  isItemDisabled?: (item: T) => boolean;

  status: SearchableComboboxStatus;
  pagination?: ComboboxPagination;

  datasetKey: string;

  disabled?: boolean;
  required?: boolean;
  clearable?: boolean;
  size?: ControlSize;

  id?: string;
  name?: string;
  invalid?: boolean;
  className?: string;
  inputRef?: Ref<HTMLInputElement>;
  autoFocus?: boolean;
  "aria-describedby"?: string;
}

const useIsoLayoutEffect =
  typeof window !== "undefined" ? useLayoutEffect : useEffect;

const USER_SEARCH_REASONS = new Set<ComboboxRootChangeEventReason>([
  "input-change",
  "input-clear",
]);

function extractSearchQueryFromClosedInput(
  nextInput: string,
  selectedLabel: string,
): string {
  if (!selectedLabel) return nextInput;
  if (nextInput.startsWith(selectedLabel)) {
    return nextInput.slice(selectedLabel.length);
  }
  if (nextInput === selectedLabel.slice(0, -1)) {
    return "";
  }
  return nextInput;
}

export function SearchableCombobox<T>({
  label,
  placeholder,
  items,
  value,
  onChange,
  searchValue,
  onSearchChange,
  open,
  onOpenChange,
  getItemKey,
  getItemLabel,
  renderItem,
  renderSelected,
  isItemDisabled,
  status,
  pagination,
  datasetKey,
  disabled = false,
  required = false,
  clearable = true,
  size = "default",
  id,
  name,
  invalid = false,
  className = "",
  inputRef: externalInputRef,
  autoFocus,
  "aria-describedby": ariaDescribedBy,
}: SearchableComboboxProps<T>) {
  const generatedId = useId();
  const inputId = id ?? `${generatedId}-combobox-input`;

  const fieldRef = useRef<HTMLDivElement>(null);
  const internalInputRef = useRef<HTMLInputElement>(null);
  const anchorRef = useRef<HTMLDivElement>(null);

  const mergedInputRef: RefCallback<HTMLInputElement> = useCallback(
    (node) => {
      internalInputRef.current = node;
      if (node && autoFocus) {
        node.setAttribute("autofocus", "");
      }
      if (typeof externalInputRef === "function") {
        externalInputRef(node);
      } else if (externalInputRef && "current" in externalInputRef) {
        (
          externalInputRef as MutableRefObject<HTMLInputElement | null>
        ).current = node;
      }
    },
    [externalInputRef, autoFocus],
  );

  // Sync HTML autofocus attribute so native <dialog>.showModal() inside Overlay focuses the input cleanly.
  useEffect(() => {
    const el = internalInputRef.current;
    if (!el) return;
    if (autoFocus) {
      el.setAttribute("autofocus", "");
    } else {
      el.removeAttribute("autofocus");
    }
  }, [autoFocus]);

  const [viewportEl, setViewportEl] = useState<HTMLDivElement | null>(null);
  const [sentinelEl, setSentinelEl] = useState<HTMLDivElement | null>(null);
  const [portalContainer, setPortalContainer] = useState<HTMLElement | null>(
    null,
  );

  const effectiveOpen = !disabled && open;

  // Resolve enclosing native <dialog> so popup stays in top layer without falling back to body.
  useIsoLayoutEffect(() => {
    const dlg = fieldRef.current?.closest("dialog");
    setPortalContainer(dlg instanceof HTMLElement ? dlg : null);
  }, [effectiveOpen]);

  // Deduplicate incoming visible items by stable key to prevent duplicate option keys.
  const visibleItems = useMemo(() => {
    const seen = new Set<string>();
    const unique: T[] = [];
    for (const item of items) {
      const key = getItemKey(item);
      if (seen.has(key)) continue;
      seen.add(key);
      unique.push(item);
    }
    return unique;
  }, [items, getItemKey]);

  // Known items retain selected value even when absent from current server search window.
  const knownItems = useMemo(() => {
    if (value === null) return visibleItems;
    const selectedKey = getItemKey(value);
    if (visibleItems.some((item) => getItemKey(item) === selectedKey)) {
      return visibleItems;
    }
    return [...visibleItems, value];
  }, [visibleItems, value, getItemKey]);

  // Reset scroll offset only when committed search/filter datasetKey changes while open.
  const lastDatasetKeyRef = useRef(datasetKey);
  useEffect(() => {
    if (lastDatasetKeyRef.current === datasetKey) return;
    lastDatasetKeyRef.current = datasetKey;
    if (effectiveOpen && viewportEl) {
      viewportEl.scrollTop = 0;
    }
  }, [datasetKey, effectiveOpen, viewportEl]);

  const triggerLoadMore = useComboboxLoadMore({
    open: effectiveOpen,
    disabled,
    kind: pagination?.kind,
    datasetKey,
    itemCount: visibleItems.length,
    onLoadMore:
      pagination?.kind === "has-more" ? pagination.onLoadMore : undefined,
    viewport: viewportEl,
    sentinel: sentinelEl,
  });

  const hasSelectedOverlay =
    !effectiveOpen && value !== null && Boolean(renderSelected);

  const controlledInputValue = effectiveOpen
    ? searchValue
    : value !== null
      ? getItemLabel(value)
      : "";

  const canClearSelection =
    !disabled && clearable && !effectiveOpen && value !== null;
  const canClearSearch = !disabled && effectiveOpen && searchValue.length > 0;

  let statusAnnouncement = "";
  if (status.kind === "loading") {
    statusAnnouncement = "Đang tải dữ liệu...";
  } else if (status.kind === "error") {
    statusAnnouncement = status.message;
  } else if (status.kind === "empty") {
    statusAnnouncement = status.message ?? "Không tìm thấy kết quả phù hợp.";
  } else if (status.kind === "ready") {
    statusAnnouncement =
      visibleItems.length > 0
        ? `Có ${visibleItems.length} lựa chọn.`
        : "Không tìm thấy kết quả phù hợp.";
  }

  const showEmptyBox =
    status.kind === "empty" ||
    (status.kind === "ready" && visibleItems.length === 0);

  return (
    <div
      ref={fieldRef}
      data-size={size}
      className={`${styles.field} ${className}`.trim()}
    >
      <Combobox.Root<T>
        items={knownItems}
        filteredItems={visibleItems}
        filter={null}
        value={value}
        open={effectiveOpen}
        inputValue={controlledInputValue}
        disabled={disabled}
        required={required}
        name={name}
        itemToStringLabel={getItemLabel}
        itemToStringValue={getItemKey}
        isItemEqualToValue={(item, current) =>
          getItemKey(item) === getItemKey(current)
        }
        onOpenChange={(nextOpen) => {
          if (disabled) return;
          onOpenChange(nextOpen);
        }}
        onValueChange={(nextValue, eventDetails) => {
          if (disabled) {
            eventDetails.cancel();
            return;
          }
          if (eventDetails.reason === "item-press") {
            const candidate = nextValue ?? null;
            if (
              candidate !== null &&
              value !== null &&
              getItemKey(candidate) === getItemKey(value)
            ) {
              return;
            }
            onChange(candidate);
            return;
          }
          if (eventDetails.reason === "clear-press") {
            if (!clearable || effectiveOpen || value === null) {
              eventDetails.cancel();
              return;
            }
            onChange(null);
            return;
          }
          eventDetails.cancel();
        }}
        onInputValueChange={(nextInput, eventDetails) => {
          if (disabled) {
            eventDetails.cancel();
            return;
          }
          if (eventDetails.reason === "clear-press") {
            if (!clearable || effectiveOpen) {
              eventDetails.cancel();
              return;
            }
            if (searchValue.length > 0) {
              onSearchChange("");
            }
            return;
          }
          if (USER_SEARCH_REASONS.has(eventDetails.reason)) {
            const query =
              !effectiveOpen && value !== null
                ? extractSearchQueryFromClosedInput(
                    nextInput,
                    getItemLabel(value),
                  )
                : nextInput;
            if (query !== searchValue || effectiveOpen) {
              onSearchChange(query);
            }
          }
        }}
      >
        <Combobox.Label
          render={<label htmlFor={inputId} />}
          className={styles.label}
        >
          <span>{label}</span>
          {required && (
            <span className={styles.requiredMark} aria-hidden="true">
              *
            </span>
          )}
        </Combobox.Label>

        <Combobox.InputGroup
          ref={anchorRef}
          data-invalid={invalid || undefined}
          data-disabled={disabled || undefined}
          data-selected-overlay={hasSelectedOverlay || undefined}
          className={styles.inputGroup}
        >
          {!hasSelectedOverlay && (
            <span className={styles.leadingIcon} aria-hidden="true">
              <Search />
            </span>
          )}

          {hasSelectedOverlay && value !== null && renderSelected && (
            <div className={styles.selectedPresentation} aria-hidden="true">
              {renderSelected(value)}
            </div>
          )}

          <Combobox.Input
            ref={mergedInputRef}
            id={inputId}
            autoFocus={autoFocus}
            placeholder={hasSelectedOverlay ? "" : placeholder}
            aria-invalid={invalid || undefined}
            aria-describedby={ariaDescribedBy}
            className={`${styles.input} ${hasSelectedOverlay ? styles.inputOverlay : ""}`.trim()}
            onKeyDown={(event) => {
              const isComposingKey =
                event.nativeEvent.isComposing ||
                event.which === 229 ||
                event.keyCode === 229;
              if (
                isComposingKey &&
                (event.key === "Enter" || event.key === "Escape")
              ) {
                event.preventDefault();
                event.preventBaseUIHandler();
                return;
              }
              if (event.key === "Enter" && effectiveOpen) {
                event.preventDefault();
              }
            }}
          />

          <div className={styles.endControls}>
            {canClearSelection && (
              <Combobox.Clear
                type="button"
                className={styles.clear}
                aria-label="Xóa lựa chọn"
                title="Xóa lựa chọn"
                onClick={() => {
                  internalInputRef.current?.focus();
                }}
              >
                <X aria-hidden="true" />
              </Combobox.Clear>
            )}
            {canClearSearch && (
              <button
                type="button"
                tabIndex={-1}
                className={styles.clear}
                aria-label="Xóa từ khóa tìm kiếm"
                title="Xóa từ khóa tìm kiếm"
                onMouseDown={(event) => {
                  // Match ComboboxClear: avoid stealing focus from input and closing popup.
                  event.preventDefault();
                }}
                onClick={() => {
                  onSearchChange("");
                  internalInputRef.current?.focus();
                }}
              >
                <X aria-hidden="true" />
              </button>
            )}
            <Combobox.Trigger
              type="button"
              className={styles.trigger}
              aria-label={effectiveOpen ? `Đóng ${label}` : `Mở ${label}`}
              disabled={disabled}
            >
              <Combobox.Icon className={styles.triggerIcon}>
                <ChevronDown aria-hidden="true" />
              </Combobox.Icon>
            </Combobox.Trigger>
          </div>
        </Combobox.InputGroup>

        <Combobox.Portal container={portalContainer ?? undefined}>
          <Combobox.Positioner
            anchor={anchorRef}
            positionMethod={portalContainer ? "fixed" : "absolute"}
            side="bottom"
            align="start"
            sideOffset={4}
            collisionBoundary="clipping-ancestors"
            collisionPadding={8}
            className={styles.positioner}
          >
            <Combobox.Popup className={styles.popup}>
              <Combobox.Status className={styles.srStatus}>
                {statusAnnouncement}
              </Combobox.Status>

              {status.kind === "loading" && (
                <div className={`${styles.feedback} ${styles.feedbackInline}`}>
                  <Loader2 className={styles.spin} aria-hidden="true" />
                  <span>Đang tải dữ liệu...</span>
                </div>
              )}

              {status.kind === "error" && (
                <div className={styles.feedback} role="alert">
                  <AlertCircle
                    className={styles.errorIcon}
                    aria-hidden="true"
                  />
                  <p className={styles.errorText}>{status.message}</p>
                  {status.onRetry && (
                    <Button
                      type="button"
                      variant="secondary"
                      disabled={disabled}
                      onClick={status.onRetry}
                    >
                      <RefreshCw aria-hidden="true" />
                      <span>Thử lại</span>
                    </Button>
                  )}
                </div>
              )}

              {showEmptyBox ? (
                <Combobox.Empty className={styles.feedback}>
                  {status.kind === "empty" && status.message
                    ? status.message
                    : "Không tìm thấy kết quả phù hợp"}
                </Combobox.Empty>
              ) : (
                status.kind !== "loading" &&
                status.kind !== "error" &&
                visibleItems.length > 0 && (
                  <div ref={setViewportEl} className={styles.listViewport}>
                    <Combobox.List className={styles.list}>
                      {(item: T) => {
                        const key = getItemKey(item);
                        const itemDisabled = isItemDisabled?.(item) ?? false;
                        return (
                          <Combobox.Item
                            key={key}
                            value={item}
                            disabled={itemDisabled}
                            data-size={size}
                            className={styles.option}
                            render={(itemProps, itemState) => {
                              const optionState: ComboboxOptionState = {
                                selected: itemState.selected,
                                highlighted: itemState.highlighted,
                                disabled: itemState.disabled,
                              };
                              return (
                                <div {...itemProps}>
                                  <div className={styles.optionContent}>
                                    {renderItem
                                      ? renderItem(item, optionState)
                                      : getItemLabel(item)}
                                  </div>
                                  <Combobox.ItemIndicator
                                    className={styles.itemIndicator}
                                  >
                                    <Check aria-hidden="true" />
                                  </Combobox.ItemIndicator>
                                </div>
                              );
                            }}
                          />
                        );
                      }}
                    </Combobox.List>
                    <div
                      ref={setSentinelEl}
                      className={styles.sentinel}
                      aria-hidden="true"
                    />
                  </div>
                )
              )}

              {pagination && (
                <div className={styles.footer}>
                  <span className={styles.footerCount}>
                    {pagination.total !== undefined
                      ? `Hiển thị ${visibleItems.length}/${pagination.total}`
                      : `Hiển thị ${visibleItems.length}`}
                  </span>

                  {pagination.kind === "loading-more" && (
                    <span className={styles.footerStatus} role="status">
                      <Loader2 className={styles.spin} aria-hidden="true" />
                      <span>Đang tải thêm...</span>
                    </span>
                  )}

                  {pagination.kind === "has-more" && (
                    <Button
                      type="button"
                      presentation="inline"
                      tone="accent"
                      disabled={disabled}
                      onClick={() => {
                        triggerLoadMore();
                      }}
                    >
                      Tải thêm
                    </Button>
                  )}

                  {pagination.kind === "load-more-error" && (
                    <div className={styles.footerStatus}>
                      <span className={styles.footerError} role="alert">
                        {pagination.message}
                      </span>
                      <Button
                        type="button"
                        presentation="inline"
                        tone="accent-strong"
                        disabled={disabled}
                        onClick={pagination.onRetry}
                      >
                        Thử lại
                      </Button>
                    </div>
                  )}

                  {pagination.kind === "complete" &&
                    visibleItems.length > 0 && (
                      <span className={styles.footerHint}>
                        ↑↓ để chọn · Enter xác nhận
                      </span>
                    )}
                </div>
              )}
            </Combobox.Popup>
          </Combobox.Positioner>
        </Combobox.Portal>
      </Combobox.Root>
    </div>
  );
}
