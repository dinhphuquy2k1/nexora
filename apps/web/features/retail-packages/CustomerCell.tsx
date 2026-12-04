import { Button } from "@nexora/ui";
import Link from "next/link";
import { Link2, MoreHorizontal, Pencil } from "lucide-react";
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
  onAssignmentRequested,
  assignmentDisabled = false,
  expanded,
  onOpen,
  mobile = false,
}: {
  row: RetailRow;
  mobile?: boolean;
  menuId: string;
  onAssignmentRequested?: (row: RetailRow, trigger: HTMLButtonElement) => void;
  assignmentDisabled?: boolean;
  expanded: boolean;
  onOpen: (anchor: CustomerMenuAnchor) => void;
}) {
  const { customer } = row;
  if (!customer)
    return (
      <div className={styles.text}>
        <span
          title="Gắn khách hàng"
          onClick={(event) => event.stopPropagation()}
        >
          <Button
            presentation="inline"
            tone="accent"
            disabled={assignmentDisabled || !onAssignmentRequested}
            onClick={(event) => {
              event.stopPropagation();
              onAssignmentRequested?.(row, event.currentTarget);
            }}
          >
            <Link2 aria-hidden="true" />
            <span>Gắn khách hàng</span>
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
          title="Thay đổi khách hàng liên kết"
          onClick={(event) => event.stopPropagation()}
        >
          <Button
            presentation="compact"
            compactSize={mobile ? "touch" : "default"}
            disabled={assignmentDisabled || !onAssignmentRequested}
            onClick={(event) => {
              event.stopPropagation();
              onAssignmentRequested?.(row, event.currentTarget);
            }}
            aria-label={`Thay đổi khách hàng liên kết cho kiện ${row.trackingCode}`}
            title="Thay đổi khách hàng liên kết"
          >
            <Pencil aria-hidden="true" />
          </Button>
        </span>
        <Button
          presentation="compact"
          compactSize={mobile ? "touch" : "default"}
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
          <MoreHorizontal aria-hidden="true" />
        </Button>
      </div>
    </div>
  );
}
