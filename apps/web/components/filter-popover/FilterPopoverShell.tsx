"use client";
import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Button, type ButtonProps } from "@nexora/ui";
import { X } from "lucide-react";
import { useDismissable } from "../../lib/hooks/use-dismissable.ts";
import styles from "./FilterPopoverShell.module.css";

export interface FilterPopoverShellProps {
  trigger: ReactNode;
  triggerLabel: string;
  dialogLabel: string;
  title: ReactNode;
  children: (controls: { close: () => void }) => ReactNode;
  onDismiss?: () => void;
  triggerPressEffect?: ButtonProps["pressEffect"];
  anchorClassName?: string;
  panelClassName?: string;
  headingClassName?: string;
  initialFocusSelector?: string;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  floatingWidth?: number;
  align?: "start" | "end";
  activeTrigger?: boolean;
  returnFocusTo?: HTMLElement | null;
}

export function FilterPopoverShell({
  trigger,
  triggerLabel,
  dialogLabel,
  title,
  children,
  onDismiss,
  triggerPressEffect = "scale",
  anchorClassName = "",
  panelClassName = "",
  headingClassName = "",
  initialFocusSelector = "select",
  open: controlledOpen,
  onOpenChange,
  floatingWidth,
  align = "start",
  activeTrigger = false,
  returnFocusTo,
}: FilterPopoverShellProps) {
  const [internalOpen, setInternalOpen] = useState(false);
  const open = controlledOpen ?? internalOpen;
  const setOpen = (next: boolean) => {
    if (controlledOpen === undefined) setInternalOpen(next);
    onOpenChange?.(next);
  };
  const panelRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const id = useId();
  const dismiss = () => {
    setOpen(false);
    onDismiss?.();
  };
  useDismissable({
    panelRef,
    triggerRef,
    isOpen: open,
    onClose: dismiss,
    onEscape: close,
  });
  useEffect(() => {
    if (!open) return;
    const raf = requestAnimationFrame(() =>
      panelRef.current
        ?.querySelector<HTMLElement>(initialFocusSelector)
        ?.focus(),
    );
    return () => cancelAnimationFrame(raf);
  }, [open, initialFocusSelector]);
  useLayoutEffect(() => {
    if (!open || !floatingWidth || !panelRef.current || !triggerRef.current)
      return;
    const panel = panelRef.current;
    const button = triggerRef.current;
    const position = () => {
      const anchor = button.getBoundingClientRect();
      const margin = 12;
      const viewportWidth = document.documentElement.clientWidth;
      const viewportHeight = window.innerHeight;
      const width = Math.min(floatingWidth, viewportWidth - 2 * margin);
      const compact = viewportWidth < 640 || viewportHeight < 600;
      const below = viewportHeight - anchor.bottom - margin;
      const above = anchor.top - margin;
      const flip =
        below < Math.min(panel.scrollHeight + 6, 480) && above > below;
      panel.style.width = `${width}px`;
      const aligned = align === "end" ? anchor.right - width : anchor.left;
      panel.style.left = `${compact ? (viewportWidth - width) / 2 : Math.max(margin, Math.min(aligned, viewportWidth - width - margin))}px`;
      panel.style.top =
        compact || flip ? "auto" : `${Math.max(margin, anchor.bottom + 6)}px`;
      panel.style.bottom = compact
        ? `${margin}px`
        : flip
          ? `${Math.max(margin, viewportHeight - anchor.top + 6)}px`
          : "auto";
      panel.style.maxHeight = `${compact ? viewportHeight - 2 * margin : Math.max(0, (flip ? above : below) - 6)}px`;
    };
    position();
    window.addEventListener("resize", position);
    window.addEventListener("scroll", position, true);
    return () => {
      window.removeEventListener("resize", position);
      window.removeEventListener("scroll", position, true);
    };
  }, [open, floatingWidth, align]);
  function close() {
    dismiss();
    (returnFocusTo?.isConnected ? returnFocusTo : triggerRef.current)?.focus();
  }
  return (
    <div className={`${styles.anchor} ${anchorClassName}`.trim()}>
      <Button
        ref={triggerRef}
        id={`${id}-trigger`}
        variant={activeTrigger && open ? "primary" : "secondary"}
        pressEffect={triggerPressEffect}
        aria-label={triggerLabel}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-controls={open ? `${id}-panel` : undefined}
        onClick={() => (open ? close() : setOpen(true))}
      >
        {trigger}
      </Button>
      {open && (
        <div
          ref={panelRef}
          id={`${id}-panel`}
          className={`${styles.panel} ${floatingWidth ? styles.floating : ""} ${panelClassName}`.trim()}
          role="dialog"
          aria-label={dialogLabel}
        >
          <div className={`${styles.heading} ${headingClassName}`.trim()}>
            <strong>{title}</strong>
            <Button
              icon
              variant="ghost"
              aria-label="Đóng bộ lọc"
              onClick={close}
            >
              <X size={14} />
            </Button>
          </div>
          {children({ close })}
        </div>
      )}
    </div>
  );
}
