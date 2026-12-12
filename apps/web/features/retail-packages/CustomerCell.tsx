import { isCustomerStatus } from "@nexora/shared";
import { Button } from "@nexora/ui";
import Link from "next/link";
import { Link2, MoreHorizontal, Pencil } from "lucide-react";
import {
  hasValidAssignmentProjection,
  sameAssignmentUuid,
} from "./shipment-assignment-policy.ts";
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
  assignmentDescriptionId,
  expanded,
  assignmentDisabled,
  assignmentDisabledReason,
  recoveryPending = false,
  onOpen,
  onAssignCustomer,
  mobile = false,
}: {
  row: RetailRow;
  mobile?: boolean;
  menuId: string;
  assignmentDescriptionId: string;
  expanded: boolean;
  assignmentDisabled: boolean;
  assignmentDisabledReason?: string;
  recoveryPending?: boolean;
  onOpen: (anchor: CustomerMenuAnchor) => void;
  onAssignCustomer: (row: RetailRow, trigger: HTMLButtonElement) => void;
}) {
  const projectionValid = hasValidAssignmentProjection(row);
  const { customer } = row;
  const consistentLinkage =
    row.customerId === null
      ? customer == null
      : customer != null &&
        sameAssignmentUuid(row.customerId, customer.id) &&
        typeof customer.code === "string" &&
        customer.code.trim().length > 0 &&
        typeof customer.name === "string" &&
        customer.name.trim().length > 0 &&
        isCustomerStatus(customer.status);

  if (!consistentLinkage) {
    return (
      <div className={styles.text}>
        <span
          className={styles.secondary}
          data-customer-projection="inconsistent"
        >
          Chưa xác minh được khách hàng
        </span>
      </div>
    );
  }

  const recoveryLabel = "Kiểm tra cập nhật liên kết khách hàng";
  const assignTriggerDisabled = assignmentDisabled || !projectionValid;
  const disabledDescriptionId =
    assignTriggerDisabled && assignmentDisabledReason
      ? assignmentDescriptionId
      : undefined;

  if (!customer)
    return (
      <div className={styles.text}>
        <span
          title={assignTriggerDisabled ? assignmentDisabledReason : undefined}
          onClick={(event) => event.stopPropagation()}
        >
          <Button
            presentation="inline"
            tone="accent"
            disabled={assignTriggerDisabled}
            aria-describedby={disabledDescriptionId}
            aria-label={
              recoveryPending
                ? `${recoveryLabel} cho kiện ${row.trackingCode}`
                : undefined
            }
            onKeyDown={(event) => {
              if (event.key === "Enter" || event.key === " ")
                event.stopPropagation();
            }}
            onClick={(event) => {
              event.stopPropagation();
              onAssignCustomer(row, event.currentTarget);
            }}
          >
            <Link2 aria-hidden="true" />
            <span>
              {recoveryPending ? "Kiểm tra cập nhật" : "Gắn khách hàng"}
            </span>
          </Button>
        </span>
        {recoveryPending ? (
          <span className={styles.secondary}>Chờ xác minh</span>
        ) : (
          <span className={`${styles.secondary} ${styles.unlinked}`}>
            <span
              className={styles.unlinkedDot}
              aria-hidden="true"
              data-retail-unlinked-dot
            />
            Chưa liên kết
          </span>
        )}
      </div>
    );

  const actionLabel = recoveryPending
    ? recoveryLabel
    : "Thay đổi khách hàng liên kết";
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
        {recoveryPending && (
          <span className={styles.secondary}>Chờ xác minh</span>
        )}
      </div>
      <div className={styles.actions}>
        <span
          title={assignTriggerDisabled ? assignmentDisabledReason : actionLabel}
          onClick={(event) => event.stopPropagation()}
        >
          <Button
            presentation="compact"
            compactSize={mobile ? "touch" : "default"}
            disabled={assignTriggerDisabled}
            aria-describedby={disabledDescriptionId}
            aria-label={`${actionLabel} cho kiện ${row.trackingCode}`}
            onKeyDown={(event) => {
              if (event.key === "Enter" || event.key === " ")
                event.stopPropagation();
            }}
            onClick={(event) => {
              event.stopPropagation();
              onAssignCustomer(row, event.currentTarget);
            }}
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
