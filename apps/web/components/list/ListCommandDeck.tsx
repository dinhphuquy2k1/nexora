import type { ReactNode } from "react";
import styles from "./ListLayout.module.css";

export type ListCommandDeckProps = {
  title: string;
  titleId?: string;
  icon: ReactNode;
  ariaLabel: string;
  actions?: ReactNode;
  tabs?: ReactNode;
  toolbar?: ReactNode;
  filters?: ReactNode;
};

export function ListCommandDeck({
  title,
  titleId,
  icon,
  ariaLabel,
  actions,
  tabs,
  toolbar,
  filters,
}: ListCommandDeckProps) {
  return (
    <section
      className={styles.commandDeck}
      aria-label={ariaLabel}
      data-list-command-deck
    >
      <div className={styles.titleRow} data-list-title-row>
        <div className={styles.titleGroup}>
          <span className={styles.brandIcon} aria-hidden="true">
            {icon}
          </span>
          <h1 id={titleId} tabIndex={-1}>
            {title}
          </h1>
        </div>
        {actions && <div className={styles.headerActions}>{actions}</div>}
      </div>
      {tabs && (
        <div className={styles.tabs} data-list-tabs>
          {tabs}
        </div>
      )}
      {toolbar}
      {filters}
    </section>
  );
}
