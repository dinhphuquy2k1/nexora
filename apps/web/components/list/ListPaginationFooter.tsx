import type { ReactNode } from "react";
import styles from "./ListLayout.module.css";

export function ListPaginationFooter({ children }: { children: ReactNode }) {
  return (
    <footer className={styles.pagination} data-list-pagination-footer>
      {children}
    </footer>
  );
}
