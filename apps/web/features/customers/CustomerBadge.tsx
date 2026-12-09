import { StatusBadge } from "@nexora/ui";
import { CustomerStatus, type CustomerStatusCode } from "@nexora/shared";
import type { Summary } from "./types.ts";
import styles from "./customers.module.css";

const tones = {
  [CustomerStatus.ACTIVE]: true,
  [CustomerStatus.INACTIVE]: false,
} satisfies Record<CustomerStatusCode, boolean>;
export function CustomerBadge({
  status,
  statusLabel,
}: {
  status: Summary["status"];
  statusLabel: Summary["statusLabel"];
}) {
  const active = status === CustomerStatus.ACTIVE;
  return (
    <StatusBadge
      ok={tones[status]}
      className={`${styles.statusChip} ${active ? styles.statusChipActive : styles.statusChipInactive}`}
    >
      <span
        className={`${styles.chipDot} ${active ? styles.chipDotActive : styles.chipDotInactive}`}
        aria-hidden="true"
      />
      <span>{statusLabel}</span>
    </StatusBadge>
  );
}
