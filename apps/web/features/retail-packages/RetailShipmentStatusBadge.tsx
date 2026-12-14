import { AlertTriangle } from "lucide-react";
import styles from "./retail-packages.module.css";

function getStatusClass(status: string | null): string {
  switch (status) {
    case "to_origin":
      return styles.statusToOrigin ?? "";
    case "at_origin":
      return styles.statusAtOrigin ?? "";
    case "in_transit":
      return styles.statusInTransit ?? "";
    case "at_dest":
      return styles.statusAtDest ?? "";
    case "delivered":
      return styles.statusDelivered ?? "";
    case "disputed":
      return styles.statusDisputed ?? "";
    default:
      return styles.statusUnknown ?? "";
  }
}

export function RetailShipmentStatusBadge({
  status,
  label,
}: {
  status: string | null;
  label: string;
}) {
  return (
    <span className={`${styles.statusBadge} ${getStatusClass(status)}`}>
      {status === null ? (
        <AlertTriangle size={12} aria-hidden="true" />
      ) : (
        <span className={styles.statusDot} aria-hidden="true" />
      )}
      {label}
    </span>
  );
}
