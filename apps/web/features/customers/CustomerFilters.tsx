import { ListToolbar } from "../../components/list/ListToolbar.tsx";
import { Button, SearchInput } from "@nexora/ui";
import { Search, X, RefreshCw } from "lucide-react";
import type { Query } from "./types.ts";
import styles from "./customers.module.css";
export function CustomerFilters({
  query,
  draft,
  onSearch,
  onClear,
  onReload,
  reloading = false,
  onClearFilters,
  filteredTotal,
  statsTotal,
}: {
  query: Query;
  draft: string;
  onSearch: (q: string) => void;
  onClear: () => void;
  onReload: () => void;
  reloading?: boolean;
  onClearFilters: () => void;
  filteredTotal?: number;
  statsTotal?: number;
}) {
  const filtered = !!(query.q || query.status || query.phone);
  return (
    <ListToolbar
      start={
        <div className={styles.searchBox}>
          <label className={styles.srOnly} htmlFor="customer-search">
            Tìm mã khách hàng, họ tên, số điện thoại
          </label>
          <SearchInput
            id="customer-search"
            name="q"
            type="text"
            maxLength={200}
            placeholder="Tìm mã khách hàng, họ tên, số điện thoại..."
            value={draft}
            onChange={(e) => onSearch(e.target.value)}
            leadingIcon={<Search />}
            clearAction={{
              label: "Xóa từ khóa tìm kiếm",
              icon: <X />,
              onClick: onClear,
            }}
          />
        </div>
      }
      end={
        <div className={styles.toolbarActions}>
          {filtered && (
            <div className={styles.filterBadge}>
              <span>Đang lọc</span>
              {filteredTotal !== undefined && (
                <span className={styles.filterCounts}>
                  ({filteredTotal}
                  {statsTotal !== undefined ? `/${statsTotal}` : ""})
                </span>
              )}
              <button
                type="button"
                className={styles.filterClearAction}
                aria-label="Xóa các điều kiện lọc hiện tại"
                title="Xóa các điều kiện lọc hiện tại"
                onClick={onClearFilters}
              >
                <X size={12} aria-hidden="true" />
                <span>Xóa lọc</span>
              </button>
            </div>
          )}
          <Button
            variant="secondary"
            onClick={onReload}
            disabled={reloading}
            aria-busy={reloading}
            aria-label="Làm mới"
          >
            <RefreshCw
              size={16}
              className={reloading ? styles.spin : undefined}
              aria-hidden="true"
            />
            <span>Làm mới</span>
          </Button>
        </div>
      }
    />
  );
}
