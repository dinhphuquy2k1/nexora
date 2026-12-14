"use client";

import { Button, Overlay } from "@nexora/ui";
import { TriangleAlert } from "lucide-react";
import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  type ReactNode,
} from "react";
import { getCurrentSessionEpoch } from "../../lib/api/workspace-auth.ts";
import styles from "./sharing.module.css";

function canRestoreFocus(
  element: HTMLElement | null | undefined,
): element is HTMLElement {
  return Boolean(
    element?.isConnected &&
      element.getClientRects().length &&
      getComputedStyle(element).visibility === "visible" &&
      !element.matches(":disabled, [aria-disabled=true]") &&
      !element.closest("[inert], [aria-hidden=true]"),
  );
}

export function SharingDialogShell({
  label,
  onClose,
  returnFocus,
  originatingTrigger,
  discardAssignments,
  children,
}: {
  label: string;
  onClose: () => void;
  returnFocus?: () => HTMLElement | null;
  originatingTrigger?: HTMLButtonElement;
  discardAssignments?: {
    count: number;
    onContinue: () => void;
    onDiscard: () => void;
  };
  children: ReactNode;
}) {
  const trigger = useRef(
    originatingTrigger ??
      (typeof document !== "undefined" &&
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null),
  );
  const resolve = useRef(returnFocus);
  resolve.current = returnFocus;
  const mounted = useRef(false);
  const overlayHost = useRef<HTMLDivElement>(null);
  const focusedAction = useRef<HTMLElement>(null);
  const continueButton = useRef<HTMLButtonElement>(null);
  const restoreAction = useRef(false);
  const confirmationId = useId();
  const confirming = Boolean(discardAssignments);
  const onContinue = discardAssignments?.onContinue;

  const continueEditing = useCallback(() => {
    if (!onContinue) return;
    restoreAction.current = true;
    onContinue();
  }, [onContinue]);

  useLayoutEffect(() => {
    const host = overlayHost.current;
    if (!confirming || !host) return;
    function cancel(event: Event) {
      // Handle native Escape before Overlay treats it as a full dismissal.
      event.preventDefault();
      event.stopPropagation();
      continueEditing();
    }
    host.addEventListener("cancel", cancel, true);
    return () => host.removeEventListener("cancel", cancel, true);
  }, [confirming, continueEditing]);

  useLayoutEffect(() => {
    if (confirming) {
      continueButton.current?.focus({ preventScroll: true });
    } else if (restoreAction.current) {
      restoreAction.current = false;
      if (canRestoreFocus(focusedAction.current))
        focusedAction.current.focus({ preventScroll: true });
    }
  }, [confirming]);

  useEffect(() => {
    mounted.current = true;
    const epoch = getCurrentSessionEpoch();
    const pathname = location.pathname;
    return () => {
      mounted.current = false;
      queueMicrotask(() => {
        if (
          mounted.current ||
          epoch !== getCurrentSessionEpoch() ||
          pathname !== location.pathname ||
          document.querySelector("dialog[open]")
        )
          return;
        const action = trigger.current;
        const target = canRestoreFocus(action) ? action : resolve.current?.();
        if (canRestoreFocus(target)) target.focus({ preventScroll: true });
      });
    };
  }, []);
  return (
    <div ref={overlayHost}>
      <Overlay
        open
        label={label}
        onDismiss={() => {
          if (confirming)
            continueButton.current?.focus({ preventScroll: true });
          else onClose();
        }}
        className={styles.overlay}
      >
        <div
          className={styles.dialogContent}
          inert={confirming}
          onFocusCapture={(event) => {
            if (event.target instanceof HTMLElement)
              focusedAction.current = event.target;
          }}
          onClickCapture={(event) => {
            const button =
              event.target instanceof Element
                ? event.target.closest("button")
                : null;
            if (button) focusedAction.current = button;
          }}
        >
          {children}
        </div>
        {discardAssignments && (
          <div
            className={styles.discardLayer}
            onPointerDown={(event) => {
              if (event.target === event.currentTarget) event.preventDefault();
            }}
          >
            <section
              className={styles.discardPanel}
              role="alertdialog"
              aria-modal="true"
              aria-labelledby={confirmationId + "-title"}
              aria-describedby={confirmationId + "-message"}
            >
              <h3 id={confirmationId + "-title"}>
                <TriangleAlert aria-hidden="true" />
                Hủy thay đổi chưa lưu?
              </h3>
              <p id={confirmationId + "-message"}>
                Bạn đã chọn khách hàng cho {discardAssignments.count} kiện hàng
                nhưng chưa lưu. Những lựa chọn này sẽ bị mất.
              </p>
              <div className={styles.actions}>
                <Button
                  ref={continueButton}
                  variant="secondary"
                  onClick={continueEditing}
                >
                  Tiếp tục chỉnh sửa
                </Button>
                <Button
                  variant="emphasis"
                  onClick={discardAssignments.onDiscard}
                >
                  Hủy thay đổi
                </Button>
              </div>
            </section>
          </div>
        )}
      </Overlay>
    </div>
  );
}
