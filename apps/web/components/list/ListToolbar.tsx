import type { ReactNode } from "react";
import styles from "./ListLayout.module.css";

export type ListToolbarProps = {
  start?: ReactNode;
  end?: ReactNode;
  className?: string;
};
export function ListToolbar({ start, end, className = "" }: ListToolbarProps) {
  return (
    <div className={`${styles.toolbar} ${className}`.trim()} data-list-toolbar>
      <div className={styles.toolbarStart}>{start}</div>
      {end && <div className={styles.toolbarEnd}>{end}</div>}
    </div>
  );
}
