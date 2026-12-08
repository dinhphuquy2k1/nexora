import { TabBar, TabCountBadge, type TabBarItem } from "@nexora/ui";
import { UsersRound, UserRoundCheck, UserRoundMinus } from "lucide-react";
import { CustomerStatus, CustomerStatusLabelsVi } from "@nexora/shared";
import type { Query, Stats } from "./types.ts";
import styles from "./customers.module.css";
type CustomerTabKey = "all" | NonNullable<Query["status"]>;
const CUSTOMER_TAB_ITEMS: readonly TabBarItem<CustomerTabKey>[] = [
  {
    id: "all",
    title: "Tất cả khách hàng",
    icon: <UsersRound size={16} />,
    activeIconColor: "var(--color-primary)",
  },
  {
    id: CustomerStatus.ACTIVE,
    title: CustomerStatusLabelsVi[CustomerStatus.ACTIVE],
    icon: <UserRoundCheck size={16} />,
    activeIconColor: "var(--color-status-success-text)",
  },
  {
    id: CustomerStatus.INACTIVE,
    title: CustomerStatusLabelsVi[CustomerStatus.INACTIVE],
    icon: <UserRoundMinus size={16} />,
    activeIconColor: "var(--color-status-pending-text)",
  },
];
export function CustomerStatsBar({
  stats,
  stale = false,
  loading,
  error,
  status,
  onChange,
}: {
  stats?: Stats | null;
  stale?: boolean;
  loading: boolean;
  error?: boolean;
  status?: Query["status"];
  onChange: (status: Query["status"]) => void;
}) {
  const counts: Record<CustomerTabKey, number | undefined> = {
    all: stats?.total,
    [CustomerStatus.ACTIVE]: stats?.active,
    [CustomerStatus.INACTIVE]: stats?.inactive,
  };
  let freshness = "unavailable";
  if (stats) freshness = stale ? "stale" : "fresh";
  return (
    <div
      className={styles.statusBand}
      aria-busy={loading}
      data-freshness={freshness}
    >
      <TabBar
        items={CUSTOMER_TAB_ITEMS}
        value={status ?? "all"}
        onValueChange={(value) => onChange(value === "all" ? undefined : value)}
        renderTrailing={(item, { active }) => (
          <TabCountBadge
            reserveDigits={3}
            value={counts[item.id]}
            active={active}
          />
        )}
        idPrefix="customer-tab"
        panelId="customer-results"
        ariaLabel="Trạng thái khách hàng"
      />
      <span role="status" className={styles.srOnly}>
        {loading
          ? "Đang tải thống kê…"
          : error
            ? "Không tải được thống kê. Các số đã giữ lại chưa được đối chiếu."
            : !stats
              ? "Thống kê chưa khả dụng từ máy chủ."
              : ""}
      </span>
    </div>
  );
}
