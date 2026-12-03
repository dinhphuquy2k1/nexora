import Link from "next/link";
import { Link2, MoreHorizontal, Pencil } from "lucide-react";
import { Button } from "@nexora/ui";
import type { RetailRow } from "./types.ts";
import styles from "./CustomerCell.module.css";

export type CustomerMenuAnchor = {
  shipmentId: string;
  customer: NonNullable<RetailRow["customer"]>;
  trigger: HTMLButtonElement;
};

export function CustomerCell({
  row,
  menuId,
  expanded,
  onOpen,
}: {
  row: RetailRow;
  menuId: string;
  expanded: boolean;
  onOpen: (anchor: CustomerMenuAnchor) => void;
}) {
  const { customer } = row;
  if (!customer)
    return (
      <div className={styles.text}>
        <span
          title="Chưa triển khai"
          onClick={(event) => event.stopPropagation()}
        >
          <Button variant="ghost" disabled>
            <Link2 size={14} aria-hidden="true" /> Gắn khách hàng
          </Button>
        </span>
        <span className={styles.secondary}>Chưa liên kết</span>
      </div>
    );

  return (
    <div className={styles.cell}>
      <div className={styles.text}>
        <Link
          className={styles.name}
          href={`/customers/${encodeURIComponent(customer.id)}`}
          prefetch={false}
          title={customer.name}
          onClick={(event) => event.stopPropagation()}
          onKeyDown={(event) => event.stopPropagation()}
        >
          {customer.name}
        </Link>
        <span className={styles.code} title={customer.code}>
          {customer.code}
        </span>
      </div>
      <div className={styles.actions}>
        <span
          title="Thay đổi khách hàng liên kết · Chưa triển khai"
          onClick={(event) => event.stopPropagation()}
        >
          <Button
            variant="ghost"
            icon
            disabled
            aria-label={`Thay đổi khách hàng liên kết cho kiện ${row.trackingCode}`}
            title="Thay đổi khách hàng liên kết"
          >
            <Pencil size={14} aria-hidden="true" />
          </Button>
        </span>
        <Button
          variant="ghost"
          icon
          title="Thao tác khách hàng"
          aria-label={`Mở menu thao tác khách hàng ${customer.name} · ${row.trackingCode}`}
          aria-expanded={expanded}
          aria-controls={expanded ? menuId : undefined}
          onKeyDown={(event) => {
            if (event.key === "Enter" || event.key === " ")
              event.stopPropagation();
          }}
          onClick={(event) => {
            event.stopPropagation();
            onOpen({
              shipmentId: row.id,
              customer,
              trigger: event.currentTarget,
            });
          }}
        >
          <MoreHorizontal size={14} aria-hidden="true" />
        </Button>
      </div>
    </div>
  );
}
