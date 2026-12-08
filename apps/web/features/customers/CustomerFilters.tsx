import { RefreshButton } from "../../components/list/RefreshButton.tsx";
import { ListToolbar } from "../../components/list/ListToolbar.tsx";
import { Button, SearchInput } from "@nexora/ui";
import { ChevronDown, PanelsTopLeft, Search, X } from "lucide-react";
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
          <span id="customer-display-description" className={styles.srOnly}>
            Hiện dùng tab trạng thái dạng đường kẻ.
          </span>
          <Button
            variant="secondary"
            disabled
            aria-describedby="customer-display-description"
            title="Hiện dùng tab trạng thái dạng đường kẻ"
          >
            <PanelsTopLeft size={16} aria-hidden="true" />
            Hiển thị
            <ChevronDown size={12} aria-hidden="true" />
          </Button>
          <RefreshButton
            refreshing={reloading}
            onClick={onReload}
            ariaLabel="Làm mới"
          />
        </div>
      }
    />
  );
}
