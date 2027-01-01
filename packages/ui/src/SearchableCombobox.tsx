"use client";

import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type FocusEvent,
  type KeyboardEvent,
  type ReactNode,
  type Ref,
  type RefCallback,
} from "react";
import { Combobox } from "@base-ui/react/combobox";
import {
  AlertCircle,
  Check,
  ChevronDown,
  Loader2,
  RefreshCw,
  Search,
  X,
} from "lucide-react";
import { Button, buttonClassName, type ControlSize } from "./Controls";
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
      requestKey: string;
      onLoadMore: () => void;
    }
  | { kind: "loading-more" }
  | {
      kind: "load-more-error";
      message: string;
      onRetry: () => void;
    }
);

export interface ComboboxResultCountInfo {
  loadedCount: number;
  total?: number;
}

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
  /** Accessible display label. Include a distinguishing field when names can repeat. */
  getItemLabel: (item: T) => string;

  renderItem?: (item: T, state: ComboboxOptionState) => ReactNode;
  /** Decorative presentation for a closed, unfocused input. Interactive descendants are unsupported. */
  renderSelected?: (item: T) => ReactNode;

  isItemDisabled?: (item: T) => boolean;

  status: SearchableComboboxStatus;
  pagination?: ComboboxPagination;
  formatResultCount?: (info: ComboboxResultCountInfo) => string;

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
  /** Keep a popup inside an owning non-modal disclosure when requested. */
  portalContainer?: HTMLElement | null;
  autoFocus?: boolean;
  "aria-describedby"?: string;
}

type KeyboardHighlightPresentation = {
  datasetKey: string;
  itemKey: string;
};

type PopupActionKind = "initial-retry" | "load-more" | "load-more-retry";

type PopupActionSnapshot = {
  kind: PopupActionKind;
  element: HTMLButtonElement;
};

type PortalTarget =
  | { kind: "unresolved" }
  | { kind: "document" }
  | { kind: "dialog"; element: HTMLDialogElement };

const EMPTY_ITEMS: readonly never[] = [];

const resultNumberFormat = new Intl.NumberFormat("vi-VN");

const useIsoLayoutEffect =
  typeof window !== "undefined" ? useLayoutEffect : useEffect;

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
  formatResultCount,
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
  portalContainer,
  autoFocus,
  "aria-describedby": ariaDescribedBy,
}: SearchableComboboxProps<T>) {
  const generatedId = useId();
  const inputId = id ?? `${generatedId}-combobox-input`;

  const fieldRef = useRef<HTMLDivElement>(null);
  const internalInputRef = useRef<HTMLInputElement>(null);
  const popupActionRef = useRef<HTMLButtonElement>(null);
  const anchorRef = useRef<HTMLDivElement>(null);
  const [inputFocused, setInputFocused] = useState(false);
  const [keyboardHighlight, setKeyboardHighlight] =
    useState<KeyboardHighlightPresentation | null>(null);
  const lastOpenRequestEvent = useRef<Event | null>(null);

  const mergedInputRef: RefCallback<HTMLInputElement> = useCallback(
    (node) => {
      internalInputRef.current = node;
      if (node && autoFocus) {
        node.setAttribute("autofocus", "");
      }
      if (typeof externalInputRef === "function") {
        const cleanup = externalInputRef(node);
        if (typeof cleanup === "function") {
          return () => {
            internalInputRef.current = null;
            cleanup();
          };
        }
      } else if (externalInputRef) {
        externalInputRef.current = node;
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
  const [portalTarget, setPortalTarget] = useState<PortalTarget>({
    kind: "unresolved",
  });
  const isDialogPortal = portalTarget.kind === "dialog";
  const focusedPopupActionRef = useRef<HTMLButtonElement | null>(null);
  const previousPopupActionRef = useRef<PopupActionSnapshot | null>(null);
  const lastScrollResetRef = useRef<{
    datasetKey: string;
    viewport: HTMLElement;
  } | null>(null);

  const effectiveOpen = !disabled && open;

  // Resolve enclosing native <dialog> before mounting Portal so initial open never mounts on body first.
  useIsoLayoutEffect(() => {
    const dlg = fieldRef.current?.closest("dialog");
    if (dlg instanceof HTMLDialogElement) {
      setPortalTarget((prev) =>
        prev.kind === "dialog" && prev.element === dlg
          ? prev
          : { kind: "dialog", element: dlg },
      );
      return;
    }
    if (fieldRef.current) {
      setPortalTarget((prev) =>
        prev.kind === "document" ? prev : { kind: "document" },
      );
    }
  }, [effectiveOpen]);

  // Deduplicate incoming items by stable key to prevent duplicate option keys.
  const uniqueItems = useMemo(() => {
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

  const selectableItems: readonly T[] =
    status.kind === "ready" ? uniqueItems : EMPTY_ITEMS;

  // Known items retain selected value even when absent from current selectable results.
  const knownItems = useMemo(() => {
    if (value === null) return selectableItems;
    const selectedKey = getItemKey(value);
    if (selectableItems.some((item) => getItemKey(item) === selectedKey)) {
      return selectableItems;
    }
    return [...selectableItems, value];
  }, [selectableItems, value, getItemKey]);

  // Reset scroll offset before observer initialization when dataset and actual viewport commit.
  useIsoLayoutEffect(() => {
    if (!effectiveOpen || !viewportEl) {
      return;
    }
    const previous = lastScrollResetRef.current;
    if (
      previous?.datasetKey === datasetKey &&
      previous.viewport === viewportEl
    ) {
      return;
    }
    viewportEl.scrollTop = 0;
    lastScrollResetRef.current = {
      datasetKey,
      viewport: viewportEl,
    };
  }, [effectiveOpen, datasetKey, viewportEl]);

  const canLoadMore =
    effectiveOpen &&
    status.kind === "ready" &&
    selectableItems.length > 0 &&
    pagination?.kind === "has-more";

  const triggerLoadMore = useComboboxLoadMore({
    enabled: canLoadMore,
    datasetKey,
    requestKey:
      pagination?.kind === "has-more" ? pagination.requestKey : undefined,
    onLoadMore:
      pagination?.kind === "has-more" ? pagination.onLoadMore : undefined,
    viewport: viewportEl,
    sentinel: sentinelEl,
  });

  const editingSelection =
    !disabled && !effectiveOpen && inputFocused && value !== null;
  useIsoLayoutEffect(() => {
    const input = internalInputRef.current;
    // Base UI can close on native focus-out before React records the blur.
    if (
      editingSelection &&
      input &&
      input.ownerDocument.activeElement === input
    ) {
      input.select();
    }
  }, [editingSelection]);

  useIsoLayoutEffect(() => {
    setKeyboardHighlight((current) =>
      effectiveOpen && current?.datasetKey === datasetKey ? current : null,
    );
  }, [datasetKey, effectiveOpen]);

  const hasSelectedOverlay =
    !effectiveOpen &&
    !inputFocused &&
    value !== null &&
    Boolean(renderSelected);

  function requestOpenChange(nextOpen: boolean, event: Event) {
    if (disabled) return;
    // Base UI can request open after reporting an edit from the same event.
    if (nextOpen) {
      if (lastOpenRequestEvent.current === event) return;
      lastOpenRequestEvent.current = event;
    }
    onOpenChange(nextOpen);
  }

  const selectedLabel = value === null ? "" : getItemLabel(value);
  const controlledInputValue = effectiveOpen ? searchValue : selectedLabel;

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
      selectableItems.length > 0
        ? `Có ${selectableItems.length} lựa chọn.`
        : "Không tìm thấy kết quả phù hợp.";
  }

  const showEmptyBox =
    status.kind === "empty" ||
    (status.kind === "ready" && selectableItems.length === 0);

  let resultCount: string | undefined;
  const showResults = status.kind === "ready" && selectableItems.length > 0;
  if (showResults) {
    const loadedCount = selectableItems.length;
    const total = pagination?.total;
    if (formatResultCount) {
      resultCount = formatResultCount(
        total === undefined ? { loadedCount } : { loadedCount, total },
      );
    } else {
      const loaded = resultNumberFormat.format(loadedCount);
      if (!pagination || pagination.kind === "complete") {
        resultCount = `Hiển thị ${loaded} kết quả`;
      } else {
        const count =
          total === undefined
            ? loaded
            : `${loaded} / ${resultNumberFormat.format(total)}`;
        resultCount = `Đã tải ${count} kết quả`;
      }
    }
  }

  const hasInitialRetryAction =
    effectiveOpen && status.kind === "error" && Boolean(status.onRetry);
  const hasLoadMoreAction =
    effectiveOpen && showResults && pagination?.kind === "has-more";
  const hasLoadMoreRetryAction =
    effectiveOpen && showResults && pagination?.kind === "load-more-error";
  const activePopupActionKind: PopupActionKind | null = hasInitialRetryAction
    ? "initial-retry"
    : hasLoadMoreAction
      ? "load-more"
      : hasLoadMoreRetryAction
        ? "load-more-retry"
        : null;

  useIsoLayoutEffect(() => {
    const prev = previousPopupActionRef.current;
    const currentElement =
      activePopupActionKind !== null && effectiveOpen && !disabled
        ? popupActionRef.current
        : null;
    const current: PopupActionSnapshot | null =
      activePopupActionKind !== null && currentElement !== null
        ? { kind: activePopupActionKind, element: currentElement }
        : null;

    previousPopupActionRef.current = current;

    if (!prev) {
      if (!current) {
        focusedPopupActionRef.current = null;
      }
      return;
    }

    if (current !== null && prev.element === current.element) {
      return;
    }

    const wasFocusedAction = focusedPopupActionRef.current === prev.element;
    if (wasFocusedAction) {
      focusedPopupActionRef.current = null;
    }

    const input = internalInputRef.current;
    if (
      !wasFocusedAction ||
      !effectiveOpen ||
      disabled ||
      !input?.isConnected ||
      input.disabled
    ) {
      return;
    }

    const doc = input.ownerDocument;
    if (!doc.hasFocus()) {
      return;
    }

    const activeElement = doc.activeElement;
    const focusWasLost =
      activeElement === doc.body ||
      activeElement === doc.documentElement ||
      activeElement === null;

    if (focusWasLost) {
      input.focus({ preventScroll: true });
    }
  });

  function activatePopupAction(action: () => void) {
    const button = popupActionRef.current;
    const input = internalInputRef.current;
    if (
      effectiveOpen &&
      !disabled &&
      button &&
      input?.isConnected &&
      !input.disabled &&
      button.ownerDocument.activeElement === button
    ) {
      focusedPopupActionRef.current = null;
      input.focus({ preventScroll: true });
    }
    action();
  }

  function onPopupActionFocus(event: FocusEvent<HTMLButtonElement>) {
    focusedPopupActionRef.current = event.currentTarget;
  }

  function onPopupActionBlur(event: FocusEvent<HTMLButtonElement>) {
    const el = event.currentTarget;
    if (focusedPopupActionRef.current !== el) {
      return;
    }
    if (event.relatedTarget !== null) {
      if (event.relatedTarget !== el) {
        focusedPopupActionRef.current = null;
      }
      return;
    }
    if (el.isConnected && el.ownerDocument.hasFocus()) {
      focusedPopupActionRef.current = null;
    }
  }

  function onPopupActionKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key !== "Tab" || event.altKey || event.ctrlKey || event.metaKey)
      return;
    // Resume sequential focus from the input's position in the document.
    const input = internalInputRef.current;
    if (!input?.isConnected || input.disabled) return;
    input.focus();
    if (event.shiftKey && input.ownerDocument.activeElement === input) {
      event.preventDefault();
      if (isDialogPortal) event.stopPropagation();
    }
  }

  return (
    <div
      ref={fieldRef}
      data-size={size}
      className={`${styles.field} ${className}`.trim()}
    >
      <Combobox.Root<T>
        items={knownItems}
        filteredItems={selectableItems}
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
        onItemHighlighted={(item, eventDetails) => {
          setKeyboardHighlight(
            item !== undefined && eventDetails.reason === "keyboard"
              ? { datasetKey, itemKey: getItemKey(item) }
              : null,
          );
        }}
        onOpenChange={(nextOpen, eventDetails) => {
          if (
            !nextOpen &&
            portalContainer &&
            eventDetails.event instanceof KeyboardEvent &&
            eventDetails.event.key === "Escape"
          ) {
            eventDetails.event.stopPropagation();
          }
          requestOpenChange(nextOpen, eventDetails.event);
        }}
        onValueChange={(nextValue, eventDetails) => {
          if (
            !disabled &&
            eventDetails.reason === "item-press" &&
            nextValue != null &&
            status.kind === "ready"
          ) {
            const nextKey = getItemKey(nextValue);
            const currentItem = selectableItems.find(
              (item) => getItemKey(item) === nextKey,
            );
            if (currentItem === undefined || isItemDisabled?.(currentItem)) {
              eventDetails.cancel();
              return;
            }
            if (value === null || getItemKey(value) !== nextKey) {
              onChange(currentItem);
            }
            return;
          }
          if (eventDetails.reason === "clear-press" && canClearSelection) {
            onChange(null);
            return;
          }
          eventDetails.cancel();
        }}
        onInputValueChange={(nextInput, eventDetails) => {
          if (disabled || eventDetails.reason !== "input-change") return;
          if (nextInput !== searchValue) onSearchChange(nextInput);
          if (!effectiveOpen) requestOpenChange(true, eventDetails.event);
        }}
      >
        <label htmlFor={inputId} className={styles.label}>
          <span>{label}</span>
          {required && (
            <span className={styles.requiredMark} aria-hidden="true">
              *
            </span>
          )}
        </label>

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
            onFocus={() => setInputFocused(true)}
            onBlur={() => setInputFocused(false)}
            onKeyDown={(event) => {
              const isComposingKey =
                event.nativeEvent.isComposing ||
                event.which === 229 ||
                event.keyCode === 229;
              if (
                isComposingKey &&
                (event.key === "Enter" || event.key === "Escape")
              ) {
                event.preventBaseUIHandler();
                return;
              }
              if (
                event.key === "Tab" &&
                !isComposingKey &&
                !event.shiftKey &&
                !event.altKey &&
                !event.ctrlKey &&
                !event.metaKey &&
                effectiveOpen
              ) {
                const action = popupActionRef.current;
                if (action?.isConnected && !action.matches(":disabled")) {
                  action.focus();
                  if (action.ownerDocument.activeElement === action) {
                    event.preventDefault();
                    // The dialog would wrap again when the portalled action is its last stop.
                    if (isDialogPortal) event.stopPropagation();
                  }
                }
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
                tabIndex={0}
                data-size={size}
                className={buttonClassName("ghost", true, styles.clear, "none")}
                aria-label="Xóa lựa chọn"
                title="Xóa lựa chọn"
              >
                <X aria-hidden="true" />
              </Combobox.Clear>
            )}
            {canClearSearch && (
              <Button
                type="button"
                variant="ghost"
                icon
                size={size}
                pressEffect="none"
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
              </Button>
            )}
            <Combobox.Trigger
              type="button"
              data-size={size}
              className={buttonClassName("ghost", true, styles.trigger, "none")}
              aria-label={effectiveOpen ? `Đóng ${label}` : `Mở ${label}`}
              disabled={disabled}
            >
              <Combobox.Icon className={styles.triggerIcon}>
                <ChevronDown aria-hidden="true" />
              </Combobox.Icon>
            </Combobox.Trigger>
          </div>
        </Combobox.InputGroup>

        {portalTarget.kind !== "unresolved" && (
          <Combobox.Portal
            container={
              portalTarget.kind === "dialog"
                ? portalTarget.element
                : (portalContainer ?? undefined)
            }
          >
            <Combobox.Positioner
              anchor={anchorRef}
              positionMethod={
                isDialogPortal || portalContainer ? "fixed" : "absolute"
              }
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
                  <div
                    className={`${styles.feedback} ${styles.feedbackInline}`}
                  >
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
                        ref={popupActionRef}
                        disabled={disabled}
                        onFocus={onPopupActionFocus}
                        onBlur={onPopupActionBlur}
                        onKeyDown={onPopupActionKeyDown}
                        onClick={() => {
                          const retry = status.onRetry;
                          if (retry) {
                            activatePopupAction(retry);
                          }
                        }}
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
                  status.kind === "ready" &&
                  selectableItems.length > 0 && (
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
                                const keyboardHighlighted =
                                  effectiveOpen &&
                                  itemState.highlighted &&
                                  !itemState.disabled &&
                                  keyboardHighlight?.datasetKey ===
                                    datasetKey &&
                                  keyboardHighlight.itemKey === key;
                                return (
                                  <div
                                    {...itemProps}
                                    data-keyboard-highlighted={
                                      keyboardHighlighted || undefined
                                    }
                                  >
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

                {showResults &&
                  pagination &&
                  pagination.kind !== "complete" && (
                    <div className={styles.paginationFeedback}>
                      {pagination.kind === "loading-more" && (
                        <span className={styles.footerStatus} role="status">
                          <Loader2 className={styles.spin} aria-hidden="true" />
                          <span>Đang tải thêm...</span>
                        </span>
                      )}

                      {pagination.kind === "has-more" && (
                        <Button
                          type="button"
                          variant="ghost"
                          ref={popupActionRef}
                          disabled={disabled}
                          onFocus={onPopupActionFocus}
                          onBlur={onPopupActionBlur}
                          onKeyDown={onPopupActionKeyDown}
                          onClick={() => activatePopupAction(triggerLoadMore)}
                        >
                          Tải thêm
                        </Button>
                      )}

                      {pagination.kind === "load-more-error" && (
                        <>
                          <span className={styles.footerError} role="alert">
                            {pagination.message}
                          </span>
                          <Button
                            type="button"
                            variant="ghost"
                            ref={popupActionRef}
                            disabled={disabled}
                            onFocus={onPopupActionFocus}
                            onBlur={onPopupActionBlur}
                            onKeyDown={onPopupActionKeyDown}
                            onClick={() =>
                              activatePopupAction(pagination.onRetry)
                            }
                          >
                            Thử lại
                          </Button>
                        </>
                      )}
                    </div>
                  )}

                {showResults && (
                  <div className={styles.footer}>
                    <span className={styles.footerCount}>{resultCount}</span>
                    {selectableItems.some(
                      (item) => !isItemDisabled?.(item),
                    ) && (
                      <span className={styles.footerHint}>
                        ↑↓ để chọn · Enter xác nhận
                      </span>
                    )}
                  </div>
                )}
              </Combobox.Popup>
            </Combobox.Positioner>
          </Combobox.Portal>
        )}
      </Combobox.Root>
    </div>
  );
}
