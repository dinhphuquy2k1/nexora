import type { RetailQuery, ShipmentPage } from "./types.ts";

type RetailListState = {
  kind:
    | "global"
    | "stage"
    | "filtered"
    | "error"
    | "invalid"
    | "unsupported"
    | "unavailable"
    | "loading"
    | "page";
  title: string;
  description: string;
  action?: "clearSearch" | "retry" | "reset";
};

/** Current-query presentation only. Retained badge statistics are never an input. */
export function retailListState({
  query,
  hasContradictions,
  invalid,
  status,
  data,
  error,
}: {
  query: RetailQuery;
  hasContradictions: boolean;
  invalid: boolean;
  status: "idle" | "loading" | "ready" | "error";
  data?: ShipmentPage;
  error?: string;
}): RetailListState {
  if (invalid)
    return {
      kind: "invalid",
      title: "Bộ lọc chưa hợp lệ",
      description: "Bộ lọc URL không hợp lệ. Không hiển thị kết quả mở rộng.",
      action: "reset",
    };
  if (query.status === "disputed")
    return {
      kind: "unsupported",
      title: "Khiếu nại chưa được hỗ trợ",
      description: "Khiếu nại: Chưa hỗ trợ.",
    };
  if (error)
    return {
      kind: "error",
      title: "Chưa tải được danh sách",
      description: error,
      action: "retry",
    };
  if (status === "loading")
    return {
      kind: "loading",
      title: "Đang tải danh sách kiện hàng",
      description: "Danh sách sẽ hiển thị khi tải xong.",
    };
  if (status !== "ready" || !data)
    return {
      kind: "unavailable",
      title: "Dữ liệu kiện hàng chưa khả dụng",
      description: "Chưa có dữ liệu xác nhận từ máy chủ.",
    };
  if (data.pagination.total > 0 && data.shipments.length === 0)
    return {
      kind: "page",
      title: "Đang cập nhật trang",
      description: "Danh sách sẽ chuyển về trang còn dữ liệu.",
    };
  if (hasContradictions && data.pagination.total === 0)
    return {
      kind: "filtered",
      title: "Không tìm thấy kiện hàng phù hợp",
      description:
        "Hãy sửa hoặc xóa điều kiện mâu thuẫn trong bộ lọc đang áp dụng.",
    };
  if (query.search.trim())
    return {
      kind: "filtered",
      title: "Không tìm thấy kiện hàng phù hợp",
      description: "Hãy thử thay đổi hoặc xóa từ khóa tìm kiếm.",
      action: "clearSearch",
    };
  if (query.quickFilter || query.filters.length)
    return {
      kind: "filtered",
      title: "Không tìm thấy kiện hàng phù hợp",
      description: "Hãy thử thay đổi hoặc xóa các điều kiện đang áp dụng.",
      action: "reset",
    };
  if (data.stats.total === 0)
    return {
      kind: "global",
      title: "Chưa có kiện hàng",
      description:
        "Danh sách kiện hàng sẽ hiển thị sau khi dữ liệu được đồng bộ.",
    };
  if (query.status !== "all")
    return {
      kind: "stage",
      title: "Không có kiện hàng ở trạng thái này",
      description: "Các kiện hàng phù hợp sẽ hiển thị tại đây.",
    };
  return {
    kind: "unavailable",
    title: "Dữ liệu kiện hàng chưa khả dụng",
    description: "Chưa có dữ liệu xác nhận từ máy chủ.",
  };
}
