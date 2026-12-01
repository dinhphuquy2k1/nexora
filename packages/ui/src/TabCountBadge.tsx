import type { ComponentPropsWithoutRef } from "react";
import styles from "./TabBar.module.css";

export interface TabCountBadgeProps extends ComponentPropsWithoutRef<"span"> {
  value?: number;
  active?: boolean;
  ariaLabel?: string;
  srText?: string;
  reserveDigits?: 3;
}

export function TabCountBadge({
  value,
  active = false,
  className = "",
  ariaLabel,
  srText,
  reserveDigits,
  ...rest
}: TabCountBadgeProps) {
  const display = value === undefined ? "—" : value === 0 ? "0" : String(value);

  const stateClass = active ? styles.badgeActive : styles.badgeInactive;

  return (
    <span
      {...rest}
      data-tab-count-badge
      data-reserve-digits={reserveDigits}
      aria-label={ariaLabel ?? rest["aria-label"]}
      className={`${styles.badge} ${stateClass} ${className}`.trim()}
    >
      <span aria-hidden={Boolean(srText)}>{display}</span>
      {srText ? <span className={styles.srOnly}>{srText}</span> : null}
    </span>
  );
}
