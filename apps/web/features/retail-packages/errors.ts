import { isUuid } from "@nexora/shared/validation";

export class ShipmentApiError extends Error {
  status: number;
  code: string;
  requestId?: string;
  readonly hasCorrelatedRequestId: boolean;
  constructor(
    status: number,
    body: unknown,
    responseRequestId?: string | null,
  ) {
    super("Không thể hoàn tất yêu cầu.");
    this.status = status;
    const b = body as Record<string, unknown> | null;
    this.code = typeof b?.code === "string" ? b.code : "";
    if (
      typeof b?.requestId === "string" &&
      /^[A-Za-z0-9-]{1,100}$/.test(b.requestId)
    )
      this.requestId = b.requestId;
    this.hasCorrelatedRequestId =
      isUuid(this.requestId) && this.requestId === responseRequestId;
  }
}
export function shipmentError(error: unknown) {
  if (error instanceof ShipmentApiError) {
    if (error.status === 401)
      return {
        message: "Phiên đăng nhập đã hết hạn.",
        denied: true,
        notFound: false,
      };
    if (error.status === 403)
      return {
        message: "Yêu cầu bị từ chối. Kiểm tra quyền truy cập.",
        denied: true,
        notFound: false,
      };
    if (error.status === 404)
      return {
        message: "Không tìm thấy kiện hàng.",
        denied: false,
        notFound: true,
      };
    const message = {
      400: "Không thể áp dụng tiêu chí tìm kiếm. Hãy kiểm tra lại bộ lọc.",
      413: "Bộ lọc quá lớn. Hãy giảm số lượng giá trị hoặc điều kiện.",
      429: "Bạn đã gửi quá nhiều yêu cầu. Vui lòng thử lại sau.",
      503: "Dịch vụ tìm kiếm đang tạm gián đoạn. Vui lòng thử lại sau.",
    }[error.status];
    if (message) return { message, denied: false, notFound: false };
  }
  return {
    message: "Không thể tải dữ liệu kiện hàng. Vui lòng thử lại.",
    denied: false,
    notFound: false,
  };
}

export const assignmentUpdateErrorMessage =
  "Không thể cập nhật khách hàng. Vui lòng thử lại.";

export const pendingAssignmentMessage =
  "Hãy tải lại dữ liệu trước khi thử lại.";

export const assignmentRateLimitMessage =
  "Có quá nhiều yêu cầu cập nhật. Vui lòng thử lại sau.";

const assignmentMessages = {
  validation: "Dữ liệu gắn khách hàng không hợp lệ. Vui lòng kiểm tra lại.",
  unauthenticated: "Phiên đăng nhập đã hết hạn.",
  forbidden: "Yêu cầu bị từ chối. Vui lòng kiểm tra quyền truy cập.",
  "not-found": "Không tìm thấy kiện hàng hoặc khách hàng được chọn.",
  "customer-inactive":
    "Khách hàng đã ngừng hoạt động. Vui lòng chọn khách hàng khác.",
  "confirmation-required":
    "Vui lòng xác nhận lại việc thay đổi khách hàng liên kết.",
  conflict:
    "Liên kết khách hàng của kiện hàng đã thay đổi. Vui lòng kiểm tra dữ liệu mới nhất trước khi tiếp tục.",
  "rate-limited": assignmentRateLimitMessage,
  rejected:
    "Không thể cập nhật liên kết khách hàng. Vui lòng kiểm tra lại dữ liệu.",
  unknown: assignmentUpdateErrorMessage,
} as const;

export type AssignmentFailureReason = keyof typeof assignmentMessages;
export interface AssignmentFailure {
  readonly outcome: "rejected" | "unknown";
  readonly reason: AssignmentFailureReason;
  readonly message: string;
  readonly returnedServerError: boolean;
}

export function assignmentFailure(error: unknown): AssignmentFailure {
  let reason: AssignmentFailureReason = "unknown";
  if (
    error instanceof ShipmentApiError &&
    error.status >= 400 &&
    error.status < 500
  ) {
    reason = "rejected";
    switch (error.status) {
      case 400:
        if (error.code === "VALIDATION_ERROR") reason = "validation";
        break;
      case 401:
        reason = "unauthenticated";
        break;
      case 403:
        reason = "forbidden";
        break;
      case 404:
        reason = "not-found";
        break;
      case 429:
        reason = "rate-limited";
        break;
      case 409:
        if (error.code === "CUSTOMER_INACTIVE") reason = "customer-inactive";
        if (error.code === "CUSTOMER_REASSIGNMENT_CONFIRMATION_REQUIRED")
          reason = "confirmation-required";
        if (error.code === "SHIPMENT_CUSTOMER_ASSIGNMENT_CONFLICT")
          reason = "conflict";
        break;
    }
  }
  return {
    outcome: reason === "unknown" ? "unknown" : "rejected",
    reason,
    message:
      reason === "unauthenticated" &&
      error instanceof ShipmentApiError &&
      error.code !== "UNAUTHORIZED"
        ? "Cần xác thực lại để tiếp tục."
        : assignmentMessages[reason],
    returnedServerError:
      error instanceof ShipmentApiError &&
      error.status === 500 &&
      error.code === "INTERNAL_ERROR" &&
      error.hasCorrelatedRequestId,
  };
}

export function formatAssignmentReconciliationError(
  outcome: AssignmentFailure["outcome"] | "confirmed",
  error: unknown,
): string {
  const write = {
    confirmed: "Đã xác nhận thao tác cập nhật.",
    rejected: "Yêu cầu cập nhật đã bị từ chối.",
    unknown: "Chưa xác định được kết quả cập nhật.",
  }[outcome];
  const status = error instanceof ShipmentApiError ? error.status : 0;
  switch (status) {
    case 401:
      return `${write} Cần xác thực lại để tiếp tục đối chiếu.`;
    case 403:
      return `${write} Không thể đối chiếu dữ liệu do quyền truy cập.`;
    case 404:
      return `${write} Kiện hàng hiện không khả dụng để đối chiếu.`;
    default:
      return outcome === "unknown"
        ? pendingAssignmentMessage
        : `${write} Chưa thể tải dữ liệu đối chiếu.`;
  }
}
