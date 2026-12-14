const { test } = require("node:test");
const assert = require("node:assert/strict");
const {
  HttpException,
  BadRequestException,
  UnauthorizedException,
  ForbiddenException,
  NotFoundException,
  HttpStatus,
} = require("@nestjs/common");
const { configure } = require("../dist/http");

// Exercise the actual registered filter without exporting implementation details.
let filter;
configure({
  getHttpAdapter: () => undefined,
  setGlobalPrefix() {},
  useGlobalFilters(value) {
    filter = value;
  },
  use() {},
  enableShutdownHooks() {},
});

const cases = [
  [
    "400",
    new BadRequestException(),
    400,
    "VALIDATION_ERROR",
    "Yêu cầu không hợp lệ",
  ],
  [
    "401",
    new UnauthorizedException(),
    401,
    "UNAUTHORIZED",
    "Chưa đăng nhập hoặc phiên đã hết hạn",
  ],
  [
    "403",
    new ForbiddenException(),
    403,
    "FORBIDDEN",
    "Không có quyền truy cập",
  ],
  ["404", new NotFoundException(), 404, "NOT_FOUND", "Không tìm thấy endpoint"],
  [
    "429",
    new HttpException({}, HttpStatus.TOO_MANY_REQUESTS),
    429,
    "TOO_MANY_REQUESTS",
    "Quá nhiều yêu cầu. Vui lòng thử lại sau.",
  ],
  [
    "unexpected error is sanitized",
    new Error("private database diagnostic"),
    500,
    "INTERNAL_ERROR",
    "Lỗi hệ thống",
  ],
  [
    "unknown status",
    new HttpException({}, 418),
    418,
    "INTERNAL_ERROR",
    "Lỗi hệ thống",
  ],
  [
    "custom fields",
    new HttpException({ code: "CUSTOM", message: "Approved message" }, 401),
    401,
    "CUSTOM",
    "Approved message",
  ],
  [
    "code only",
    new HttpException({ code: "CUSTOM" }, 401),
    401,
    "CUSTOM",
    "Chưa đăng nhập hoặc phiên đã hết hạn",
  ],
  [
    "message only",
    new HttpException({ message: "private diagnostic" }, 401),
    401,
    "UNAUTHORIZED",
    "Chưa đăng nhập hoặc phiên đã hết hạn",
  ],
  [
    "404 custom fields",
    new HttpException({ code: "CUSTOM", message: "private path" }, 404),
    404,
    "CUSTOM",
    "Không tìm thấy endpoint",
  ],
  [
    "404 message only",
    new HttpException({ message: "private path" }, 404),
    404,
    "NOT_FOUND",
    "Không tìm thấy endpoint",
  ],
  [
    "string response",
    new HttpException("private diagnostic", 403),
    403,
    "FORBIDDEN",
    "Không có quyền truy cập",
  ],
  [
    "non-string code",
    new HttpException({ code: 123, message: "private diagnostic" }, 400),
    400,
    "VALIDATION_ERROR",
    "Yêu cầu không hợp lệ",
  ],
  [
    "non-string message",
    new HttpException({ code: "CUSTOM", message: ["private diagnostic"] }, 400),
    400,
    "CUSTOM",
    "Yêu cầu không hợp lệ",
  ],
  [
    "unknown status with custom fields",
    new HttpException({ code: "CUSTOM", message: "Approved message" }, 422),
    422,
    "CUSTOM",
    "Approved message",
  ],
];

for (const [status, message] of [
  [400, "Yêu cầu không hợp lệ"],
  [401, "Chưa đăng nhập hoặc phiên đã hết hạn"],
  [403, "Không có quyền truy cập"],
  [404, "Không tìm thấy endpoint"],
  [409, "Lỗi hệ thống"],
  [500, "Lỗi hệ thống"],
]) {
  cases.push([
    `rejects arbitrary issues on ${status}`,
    new HttpException(
      {
        code: "VALIDATION_ERROR",
        issues: [{ field: "phone", code: "INVALID_PHONE", value: "private" }],
      },
      status,
    ),
    status,
    "VALIDATION_ERROR",
    message,
  ]);
}

for (const [name, error, status, code, message] of cases) {
  test(`HTTP filter preserves ${name}`, () => {
    for (const requestId of ["request-one", "request-two"]) {
      let actualStatus;
      let body;
      const response = {
        locals: { requestId },
        status(value) {
          actualStatus = value;
          return this;
        },
        json(value) {
          body = value;
        },
      };
      filter.catch(error, {
        switchToHttp: () => ({ getResponse: () => response }),
      });
      assert.equal(actualStatus, status);
      assert.deepEqual(body, { code, message, requestId });
    }
  });
}

test("Search body parser failures return a safe status and request identity", (t) => {
  t.mock.method(console, "error", () => {});
  for (const [method, path, type, status, code] of [
    [
      "POST",
      "/api/shipments/search",
      "entity.too.large",
      413,
      "PAYLOAD_TOO_LARGE",
    ],
    [
      "POST",
      "/api/shipments/search/",
      "entity.parse.failed",
      400,
      "VALIDATION_ERROR",
    ],
    ["GET", "/api/shipments/search", "entity.too.large", 500, "INTERNAL_ERROR"],
    [
      "POST",
      "/api/shipments/customer-assignment",
      "entity.too.large",
      500,
      "INTERNAL_ERROR",
    ],
  ]) {
    const response = {
      locals: { requestId: "search-body" },
      status(value) {
        assert.equal(value, status);
        return this;
      },
      json(value) {
        assert.equal(value.code, code);
        assert.equal(value.requestId, "search-body");
        assert.equal(
          JSON.stringify(value).includes("private body data"),
          false,
        );
      },
    };
    filter.catch(Object.assign(new Error("private body data"), { type }), {
      switchToHttp: () => ({
        getResponse: () => response,
        getRequest: () => ({ method, path }),
      }),
    });
  }
});

test("unexpected 500 logs only allowlisted database codes and request identity", (t) => {
  const diagnostic = t.mock.method(console, "error", () => {});
  let body;
  const response = {
    locals: { requestId: "request-diagnostic" },
    status(value) {
      assert.equal(value, 500);
      return this;
    },
    json(value) {
      body = value;
    },
  };
  const host = { switchToHttp: () => ({ getResponse: () => response }) };
  const error = Object.assign(new Error("private database diagnostic"), {
    code: "P2010",
    meta: {
      driverAdapterError: {
        cause: { originalCode: "42501", originalMessage: "private SQL" },
      },
      message: "private parameters",
    },
  });
  filter.catch(error, host);
  assert.deepEqual(body, {
    code: "INTERNAL_ERROR",
    message: "Lỗi hệ thống",
    requestId: "request-diagnostic",
  });
  assert.deepEqual(
    diagnostic.mock.calls.map(({ arguments: args }) => args.map(JSON.parse)),
    [
      [
        {
          level: "error",
          event: "http_error",
          requestId: "request-diagnostic",
          status: 500,
          errorCode: "P2010",
          sqlState: "42501",
        },
      ],
    ],
  );
  let bodyTypeReads = 0;
  const unreadableBodyType = Object.defineProperty(
    new Error("private"),
    "type",
    {
      get() {
        bodyTypeReads++;
        throw new Error("unreadable body parser type");
      },
    },
  );
  assert.doesNotThrow(() => filter.catch(unreadableBodyType, host));
  assert.equal(bodyTypeReads, 0);
  assert.equal(body.code, "INTERNAL_ERROR");
  diagnostic.mock.resetCalls();

  const invalid = Object.assign(new Error("private message"), {
    code: "P2010",
    meta: { code: "12345", message: "private detail" },
  });
  const unreadable = new Error("private message");
  Object.defineProperty(unreadable, "code", {
    get() {
      throw Error("private getter diagnostic");
    },
  });
  filter.catch(invalid, host);
  filter.catch(unreadable, host);
  assert.deepEqual(
    diagnostic.mock.calls.map(({ arguments: [log] }) => JSON.parse(log)),
    [
      {
        level: "error",
        event: "http_error",
        requestId: "request-diagnostic",
        status: 500,
        errorCode: "P2010",
      },
      {
        level: "error",
        event: "http_error",
        requestId: "request-diagnostic",
        status: 500,
        errorCode: "UNKNOWN_ERROR",
      },
    ],
  );
});
