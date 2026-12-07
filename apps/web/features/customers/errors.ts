import {
  readCustomerValidationIssues,
  type CustomerValidationIssue,
} from "@nexora/shared/validation";

const createFields = {
  name: { name: "name", label: "họ và tên" },
  phone: { name: "phone", label: "số điện thoại" },
  email: { name: "email", label: "email" },
  note: { name: "note", label: "ghi chú" },
  "address.label": { name: "label", label: "nhãn địa chỉ" },
  "address.recipientName": { name: "recipientName", label: "tên người nhận" },
  "address.recipientPhone": {
    name: "recipientPhone",
    label: "số điện thoại người nhận",
  },
  "address.countryCode": { name: "countryCode", label: "mã quốc gia" },
  "address.addressText": { name: "addressText", label: "địa chỉ nhận hàng" },
} as const satisfies Record<
  CustomerValidationIssue["field"],
  { name: string; label: string }
>;

export type CreateFieldName =
  (typeof createFields)[keyof typeof createFields]["name"];
export type CreateFieldErrors = Partial<Record<CreateFieldName, string>>;

function issueMessage({ field, code }: CustomerValidationIssue): string {
  const { label } = createFields[field];
  switch (code) {
    case "REQUIRED":
      return `Vui lòng nhập ${label}.`;
    case "TOO_LONG":
      return `Nội dung của trường ${label} vượt quá độ dài cho phép.`;
    case "INVALID_EMAIL":
      return "Email chưa đúng định dạng.";
    case "INVALID_PHONE":
      return field === "address.recipientPhone"
        ? "Số điện thoại người nhận không hợp lệ. Bạn có thể để trống để sử dụng số điện thoại khách hàng."
        : "Số điện thoại không hợp lệ. Vui lòng nhập số Việt Nam hợp lệ hoặc số quốc tế có mã quốc gia.";
    case "INVALID_COUNTRY_CODE":
      return "Mã quốc gia phải là mã ISO hai ký tự hợp lệ.";
    case "INVALID_VALUE":
      return `Vui lòng kiểm tra giá trị của trường ${label}.`;
  }
}

export class CustomerApiError extends Error {
  status: number;
  code: string;
  requestId?: string;
  readonly issues?: CustomerValidationIssue[];
  constructor(status: number, body: unknown, creatingCustomer = false) {
    super("Không thể hoàn tất yêu cầu.");
    this.status = status;
    const b = body as Record<string, unknown> | null;
    this.code = typeof b?.code === "string" ? b.code : "";
    if (creatingCustomer && status === 400 && this.code === "VALIDATION_ERROR")
      this.issues = readCustomerValidationIssues(b?.issues);
    if (
      typeof b?.requestId === "string" &&
      /^[A-Za-z0-9-]{1,100}$/.test(b.requestId)
    )
      this.requestId = b.requestId;
  }
}
/** A missing/5xx response cannot prove that the server rejected the write. */
export function customerPowerFailure(error: unknown) {
  const ambiguous = !(error instanceof CustomerApiError) || error.status >= 500;
  return {
    reconcile:
      ambiguous ||
      (error instanceof CustomerApiError &&
        [403, 404, 409].includes(error.status)),
    message: ambiguous
      ? "Chưa xác định được kết quả cập nhật. Đang đối chiếu dữ liệu từ máy chủ; không gửi lại thao tác."
      : customerError(error).message,
  };
}
export function customerError(error: unknown): {
  message: string;
  field?: string;
  fieldErrors?: CreateFieldErrors;
  unauthenticated?: boolean;
  notFound?: boolean;
  requestId?: string;
} {
  if (!(error instanceof CustomerApiError))
    return {
      message:
        "Không kết nối được hoặc phản hồi không hợp lệ. Vui lòng tải lại trước khi thử lại thao tác.",
    };
  const base = { requestId: error.requestId };
  if (error.status === 401)
    return {
      ...base,
      message: "Phiên đăng nhập đã hết hạn.",
      unauthenticated: true,
    };
  if (error.status === 404)
    return {
      ...base,
      message: "Không tìm thấy khách hàng hoặc địa chỉ.",
      notFound: true,
    };
  if (error.status === 403)
    return {
      ...base,
      message:
        "Yêu cầu bị từ chối. Kiểm tra quyền truy cập hoặc nguồn gửi yêu cầu.",
    };
  if (error.status === 409) {
    switch (error.code) {
      case "CUSTOMER_PHONE_EXISTS":
        return {
          ...base,
          message: "Số điện thoại đã được sử dụng cho khách hàng khác.",
          field: "phone",
        };
      case "LAST_CUSTOMER_ADDRESS":
        return { ...base, message: "Không thể xóa địa chỉ cuối cùng." };
      case "DEFAULT_ADDRESS_REASSIGN_REQUIRED":
        return {
          ...base,
          message: "Cần chuyển địa chỉ mặc định trước khi xóa.",
        };
      default:
        return { ...base, message: "Dữ liệu đã thay đổi. Vui lòng tải lại." };
    }
  }
  if (error.issues) {
    const fieldErrors: CreateFieldErrors = {};
    for (const issue of error.issues)
      fieldErrors[createFields[issue.field].name] = issueMessage(issue);
    return {
      ...base,
      message: "Thông tin khách hàng chưa hợp lệ.",
      fieldErrors,
    };
  }
  if (error.status === 400)
    return {
      ...base,
      message: "Thông tin chưa hợp lệ. Kiểm tra các trường và giới hạn độ dài.",
    };
  return {
    ...base,
    message:
      "Dịch vụ tạm thời không khả dụng. Vui lòng tải lại trước khi thử lại thao tác.",
  };
}
