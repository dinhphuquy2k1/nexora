import Link from "next/link";
import { createPortal } from "react-dom";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Copy, Filter, Settings, Share2, User } from "lucide-react";
import { customerApi } from "../customers/api.ts";
import { CustomerApiError } from "../customers/errors.ts";
import { getCurrentSessionEpoch } from "../../lib/api/workspace-auth.ts";
import { useDismissable } from "../../lib/hooks/use-dismissable.ts";
import type { CustomerMenuAnchor } from "./CustomerCell.tsx";
import styles from "./CustomerActionsMenu.module.css";

type PhoneState =
  | { status: "loading" | "error" }
  | { status: "ready"; phone: string };

const phoneLabels = {
  loading: "Đang tải số điện thoại…",
  error: "Chưa tải được số điện thoại",
};

const unavailable = [
  { label: "Xem tất cả kiện của khách hàng", Icon: Filter },
  { label: "Chia sẻ toàn bộ kiện hàng", Icon: Share2 },
  { label: "Sao chép liên kết theo dõi", Icon: Copy },
  { label: "Quản lý liên kết chia sẻ", Icon: Settings },
] as const;

function UnavailableAction({ label, Icon }: (typeof unavailable)[number]) {
  return (
    <button type="button" className={styles.item} disabled>
      <Icon size={14} aria-hidden="true" />
      <span>
        {label}
        <small>Chưa triển khai</small>
      </span>
    </button>
  );
}

export function CustomerActionsMenu({
  anchor,
  id,
  onClose,
}: {
  anchor: CustomerMenuAnchor;
  id: string;
  onClose: () => void;
}) {
  const { customer, trigger } = anchor;
  const panelRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(trigger);
  const linkRef = useRef<HTMLAnchorElement>(null);
  const [phone, setPhone] = useState<PhoneState>({ status: "loading" });
  useDismissable({ panelRef, triggerRef, onClose });

  useEffect(() => {
    const controller = new AbortController();
    const epoch = getCurrentSessionEpoch();
    const current = () =>
      !controller.signal.aborted && epoch === getCurrentSessionEpoch();
    void customerApi.get(customer.id, controller.signal).then(
      (detail) => {
        if (!current()) return;
        if (detail.id !== customer.id || !detail.phone.trim())
          setPhone({ status: "error" });
        else setPhone({ status: "ready", phone: detail.phone });
      },
      (error: unknown) => {
        if (!current()) return;
        if (error instanceof CustomerApiError && error.status === 401)
          onClose();
        else setPhone({ status: "error" });
      },
    );
    return () => controller.abort();
  }, [customer.id, onClose]);

  useLayoutEffect(() => {
    const panel = panelRef.current;
    if (!panel || !trigger.isConnected || !trigger.getClientRects().length)
      return;
    const rect = trigger.getBoundingClientRect();
    const width = panel.offsetWidth;
    const height = panel.offsetHeight;
    const margin = 10;
    const gap = 6;
    const below = rect.bottom + gap;
    const above = rect.top - gap - height;
    const maxTop = Math.max(margin, window.innerHeight - height - margin);
    const maxLeft = Math.max(margin, window.innerWidth - width - margin);
    panel.style.left = `${Math.max(margin, Math.min(rect.right - width, maxLeft))}px`;
    panel.style.top = `${Math.max(margin, Math.min(below <= maxTop ? below : above >= margin ? above : maxTop, maxTop))}px`;
  }, [trigger, phone]);

  useLayoutEffect(() => {
    if (trigger.isConnected && trigger.getClientRects().length)
      linkRef.current?.focus({ preventScroll: true });
  }, [trigger]);

  useLayoutEffect(() => {
    const closeOnScroll = (event: Event) => {
      if (
        !(
          event.target instanceof Node &&
          panelRef.current?.contains(event.target)
        )
      )
        onClose();
    };
    const closeOnFocusOutside = (event: FocusEvent) => {
      const next = event.target;
      if (
        next instanceof Node &&
        next !== trigger &&
        !panelRef.current?.contains(next)
      )
        onClose();
    };
    document.addEventListener("focusin", closeOnFocusOutside);
    window.addEventListener("scroll", closeOnScroll, true);
    window.addEventListener("resize", onClose);
    return () => {
      document.removeEventListener("focusin", closeOnFocusOutside);
      window.removeEventListener("scroll", closeOnScroll, true);
      window.removeEventListener("resize", onClose);
    };
  }, [onClose, trigger]);

  return createPortal(
    <div
      className={styles.panel}
      ref={panelRef}
      id={id}
      role="group"
      aria-label={`Thao tác khách hàng ${customer.name}`}
      onClick={(event) => event.stopPropagation()}
      onKeyDown={(event) => {
        if (event.key !== "Tab") return;
        if (event.shiftKey) event.preventDefault();
        // Resume native forward traversal from the trigger, outside the portal.
        if (trigger.isConnected && trigger.getClientRects().length)
          trigger.focus({ preventScroll: true });
        onClose();
      }}
    >
      <div className={styles.header}>
        <div title={customer.name} className={styles.name}>
          {customer.name}
        </div>
        <div className={styles.metadata}>
          <span>{customer.code}</span>
          <span aria-hidden="true">·</span>
          <span>
            {phone.status === "ready" ? phone.phone : phoneLabels[phone.status]}
          </span>
        </div>
      </div>
      <Link
        ref={linkRef}
        className={styles.item}
        href={`/customers/${encodeURIComponent(customer.id)}`}
        prefetch={false}
        onClick={onClose}
      >
        <User size={14} aria-hidden="true" />
        Xem thông tin khách hàng
      </Link>
      <UnavailableAction {...unavailable[0]} />
      <hr className={styles.divider} />
      {unavailable.slice(1).map((action) => (
        <UnavailableAction key={action.label} {...action} />
      ))}
    </div>,
    document.body,
  );
}
