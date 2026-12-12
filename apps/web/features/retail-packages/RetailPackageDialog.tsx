"use client";
import { useEffect, useRef, type ReactNode } from "react";
import { Overlay } from "@nexora/ui";
import styles from "./retail-packages.module.css";
export type RetailPackageDialogSize = "detail" | "compact" | "sharing";

const DIALOG_OVERLAY_CLASS: Record<RetailPackageDialogSize, string> = {
  detail: styles.packageOverlay,
  compact: `${styles.packageOverlay} ${styles.packageOverlayCompact}`,
  sharing: `${styles.packageOverlay} ${styles.packageOverlaySharing}`,
};

function isFocusableReturnTarget(element: HTMLElement): boolean {
  if (!element.isConnected || !element.getClientRects().length) return false;
  if ("disabled" in element && Boolean((element as HTMLButtonElement).disabled))
    return false;
  if (element.getAttribute("aria-disabled") === "true") return false;
  if (element.closest("[inert], [aria-hidden='true']")) return false;
  return true;
}

/** Retail-only return policy; native Overlay remains the modal/focus-trap authority. */
export function RetailPackageDialog({
  label,
  size = "detail",
  returnFocusTarget,
  onClose,
  children,
}: {
  label: string;
  size?: RetailPackageDialogSize;
  returnFocusTarget?: () => HTMLElement | null | undefined;
  onClose: () => void;
  children: ReactNode;
}) {
  const trigger = useRef<HTMLElement | null>(
    typeof document !== "undefined" &&
      document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null,
  );
  const returnFocusRef = useRef(returnFocusTarget);
  returnFocusRef.current = returnFocusTarget;
  const activeRef = useRef(false);

  useEffect(() => {
    activeRef.current = true;
    return () => {
      activeRef.current = false;
      const resolver = returnFocusRef.current;
      queueMicrotask(() => {
        if (activeRef.current) return;
        if (document.querySelector("dialog[open]")) return;
        const resolved = resolver ? resolver() : trigger.current;
        if (resolved === null) return;
        if (resolved && isFocusableReturnTarget(resolved)) {
          resolved.focus();
          if (document.activeElement === resolved) return;
        }
        const heading = document.querySelector<HTMLElement>(
          "#retail-packages-heading",
        );
        if (heading && isFocusableReturnTarget(heading)) heading.focus();
      });
    };
  }, []);
  return (
    <Overlay
      open
      side={false}
      className={DIALOG_OVERLAY_CLASS[size]}
      label={label}
      onDismiss={onClose}
    >
      {children}
    </Overlay>
  );
}
