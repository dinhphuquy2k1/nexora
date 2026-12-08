// Synthetic read-only presentation records, never imported by a product route.
import { CustomerStatus, CustomerStatusLabelsVi } from "@nexora/shared";
import type { Summary, Query } from "../../features/customers/types.ts";
const rows: Summary[] = Array.from({ length: 40 }, (_, index) => {
  const status = index % 2 ? CustomerStatus.INACTIVE : CustomerStatus.ACTIVE;
  const longContact = index === 0 || index === 20;
  return {
    id: `20000000-0000-4000-8000-${String(index + 1).padStart(12, "0")}`,
    code: `KH${String(index + 1).padStart(6, "0")}`,
    name: longContact
      ? `Synthetic customer ${index + 1} ${"Nguyễn Văn Trường ".repeat(7).trim()}`
      : `Synthetic customer ${index + 1}`,
    phone: "+84900000001",
    email: longContact
      ? `${"long-contact-".repeat(4)}customer@example.test`
      : null,
    note: null,
    status,
    statusLabel: CustomerStatusLabelsVi[status],
    createdAt: "2026-11-20T00:00:00.000Z",
    updatedAt: "2026-11-20T00:00:00.000Z",
  };
});
export function customerListFixture(query: Query) {
  const searched = rows.filter(
    (row) =>
      !query.q ||
      `${row.code} ${row.name}`.toLowerCase().includes(query.q.toLowerCase()),
  );
  const filtered = searched.filter(
    (row) => !query.status || row.status === query.status,
  );
  return {
    customers: filtered.slice(
      (query.page - 1) * query.pageSize,
      query.page * query.pageSize,
    ),
    pagination: {
      page: query.page,
      pageSize: query.pageSize,
      total: filtered.length,
      totalPages: Math.ceil(filtered.length / query.pageSize),
    },
    stats: {
      total: searched.length,
      active: searched.filter((r) => r.status === CustomerStatus.ACTIVE).length,
      inactive: searched.filter((r) => r.status === CustomerStatus.INACTIVE)
        .length,
    },
  };
}
export function customerDetailFixture(id: string) {
  const customer = rows.find((row) => row.id === id);
  if (!customer) throw Error("SYNTHETIC_CUSTOMER_REQUIRED");
  return { customer: { ...customer, addresses: [] } };
}
