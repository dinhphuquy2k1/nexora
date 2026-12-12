"use client";

import { Overlay } from "@nexora/ui";
import { useEffect, useRef, type ReactNode } from "react";
import styles from "./sharing.module.css";

function canRestoreFocus(
  element: HTMLElement | null | undefined,
): element is HTMLElement {
  return Boolean(
    element?.isConnected &&
      element.getClientRects().length &&
      !element.matches(":disabled, [aria-disabled=true]") &&
      !element.closest("[inert], [aria-hidden=true]"),
  );
}

export function SharingDialogShell({
  label,
  onClose,
  returnFocus,
  children,
}: {
  label: string;
  onClose: () => void;
  returnFocus?: () => HTMLElement | null;
  children: ReactNode;
}) {
  const trigger = useRef(
    typeof document !== "undefined" &&
      document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null,
  );
  const resolve = useRef(returnFocus);
  resolve.current = returnFocus;
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      queueMicrotask(() => {
        if (mounted.current || document.querySelector("dialog[open]")) return;
        const action = trigger.current;
        const target = canRestoreFocus(action) ? action : resolve.current?.();
        if (canRestoreFocus(target)) target.focus({ preventScroll: true });
      });
    };
  }, []);
  return (
    <Overlay open label={label} onDismiss={onClose} className={styles.overlay}>
      {children}
    </Overlay>
  );
}
