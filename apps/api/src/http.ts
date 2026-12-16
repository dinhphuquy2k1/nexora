import { loadDeploymentPolicy } from "@nexora/shared";
import {
  readCustomerValidationIssues,
  type CustomerValidationIssue,
} from "@nexora/shared/validation";
import { trustedProxies } from "./proxy-policy";
import { Catch, HttpException, HttpStatus } from "@nestjs/common";
import type {
  ArgumentsHost,
  ExceptionFilter,
  INestApplication,
} from "@nestjs/common";
import { ApiProperty, DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import { ExpressAdapter } from "@nestjs/platform-express";
import { randomUUID } from "node:crypto";
import type { Request, Response, NextFunction } from "express";
import { API_JSON_BODY_LIMIT_BYTES } from "./common/http/json-body-limit";
export class ApiErrorDto {
  @ApiProperty() code!: string;
  @ApiProperty() message!: string;
  @ApiProperty() requestId!: string;
}
export class CustomerCreateValidationHttpException extends HttpException {
  readonly issues: readonly CustomerValidationIssue[] | undefined;

  constructor(issues: readonly CustomerValidationIssue[]) {
    const safeIssues = readCustomerValidationIssues(issues);
    super(
      {
        code: "VALIDATION_ERROR",
        message: "Thông tin khách hàng chưa hợp lệ.",
        issues: safeIssues,
      },
      HttpStatus.BAD_REQUEST,
    );
    this.issues = safeIssues;
  }
}

interface HttpErrorDefinition {
  readonly code: string;
  readonly message: string;
}

const HTTP_ERROR_DEFAULTS: Readonly<
  Partial<Record<number, HttpErrorDefinition>>
> = {
  [HttpStatus.BAD_REQUEST]: {
    code: "VALIDATION_ERROR",
    message: "Yêu cầu không hợp lệ",
  },
  [HttpStatus.UNAUTHORIZED]: {
    code: "UNAUTHORIZED",
    message: "Chưa đăng nhập hoặc phiên đã hết hạn",
  },
  [HttpStatus.FORBIDDEN]: {
    code: "FORBIDDEN",
    message: "Không có quyền truy cập",
  },
  [HttpStatus.NOT_FOUND]: {
    code: "NOT_FOUND",
    message: "Không tìm thấy endpoint",
  },
  [HttpStatus.TOO_MANY_REQUESTS]: {
    code: "TOO_MANY_REQUESTS",
    message: "Quá nhiều yêu cầu. Vui lòng thử lại sau.",
  },
};

const INTERNAL_ERROR_DEFAULT: HttpErrorDefinition = {
  code: "INTERNAL_ERROR",
  message: "Lỗi hệ thống",
};

const DATABASE_ERROR_CODES = new Set([
  "P1001", // Database is unreachable.
  "P1010", // User was denied access.
  "P2003", // Foreign key constraint.
  "P2010", // Raw query failed.
  "P2024", // Connection pool timeout.
  "P2028", // Transaction API error.
  "P2034", // Write conflict or deadlock.
]);
const DATABASE_SQL_STATES = new Set([
  "42501", // Insufficient privilege.
  "42P01", // Undefined table.
  "42703", // Undefined column.
  "23503", // Foreign key violation.
  "23514", // Check constraint violation.
  "40001", // Serialization failure.
  "40P01", // Deadlock.
  "55P03", // Lock unavailable.
  "57014", // Query canceled.
  "P0001", // Raised exception.
]);

function httpFailureDiagnostic(error: unknown): {
  errorCode: string;
  sqlState?: string;
} {
  try {
    if (error instanceof Error) {
      const database = error as Error & {
        code?: unknown;
        meta?: {
          code?: unknown;
          driverAdapterError?: { cause?: { originalCode?: unknown } };
        };
      };
      const errorCode = database.code;
      if (
        typeof errorCode === "string" &&
        DATABASE_ERROR_CODES.has(errorCode)
      ) {
        const meta = errorCode === "P2010" ? database.meta : undefined;
        const sqlState =
          meta?.driverAdapterError?.cause?.originalCode ?? meta?.code;
        if (typeof sqlState === "string" && DATABASE_SQL_STATES.has(sqlState))
          return { errorCode, sqlState };
        return { errorCode };
      }
    }
  } catch {
    // Throwables with accessor properties must not disrupt the error response.
  }
  return { errorCode: "UNKNOWN_ERROR" };
}

function boundedJsonBodyError(
  error: unknown,
  request: () => Request,
): number | undefined {
  if (typeof error !== "object" || error === null) return undefined;
  let type: unknown;
  try {
    type = Object.getOwnPropertyDescriptor(error, "type")?.value;
  } catch {
    // The parser sets a plain own property. Other throwables may be proxies.
    return undefined;
  }
  if (type !== "entity.too.large" && type !== "entity.parse.failed")
    return undefined;
  const req = request();
  const path = req.path.replace(/\/$/, "");
  const limitedRoute =
    (req.method === "POST" &&
      ["/api/shipments/search", "/api/filter-preferences"].includes(path)) ||
    (req.method === "PUT" && /^\/api\/filter-preferences\/[^/]+$/.test(path));
  if (!limitedRoute) return undefined;
  return type === "entity.too.large"
    ? HttpStatus.PAYLOAD_TOO_LARGE
    : HttpStatus.BAD_REQUEST;
}

@Catch()
class ErrorFilter implements ExceptionFilter {
  catch(error: unknown, host: ArgumentsHost) {
    const context = host.switchToHttp();
    const res = context.getResponse<Response>();
    const boundedBodyStatus = boundedJsonBodyError(error, () =>
      context.getRequest<Request>(),
    );
    const status =
      boundedBodyStatus ??
      (error instanceof HttpException
        ? error.getStatus()
        : HttpStatus.INTERNAL_SERVER_ERROR);
    const responseObj =
      error instanceof HttpException &&
      typeof error.getResponse() === "object" &&
      error.getResponse() !== null
        ? (error.getResponse() as Record<string, unknown>)
        : null;

    const defaults =
      boundedBodyStatus === HttpStatus.PAYLOAD_TOO_LARGE
        ? {
            code: "PAYLOAD_TOO_LARGE",
            message: "Dữ liệu yêu cầu vượt quá giới hạn",
          }
        : (HTTP_ERROR_DEFAULTS[status] ?? INTERNAL_ERROR_DEFAULT);
    const hasCustomCode = typeof responseObj?.code === "string";
    const code = hasCustomCode ? responseObj.code : defaults.code;
    const message =
      status !== HttpStatus.NOT_FOUND &&
      hasCustomCode &&
      typeof responseObj?.message === "string"
        ? responseObj.message
        : defaults.message;

    const issues =
      error instanceof CustomerCreateValidationHttpException &&
      status === HttpStatus.BAD_REQUEST &&
      code === "VALIDATION_ERROR"
        ? readCustomerValidationIssues(error.issues)
        : undefined;

    if (status === HttpStatus.INTERNAL_SERVER_ERROR) {
      console.error(
        JSON.stringify({
          level: "error",
          event: "http_error",
          requestId: res.locals.requestId,
          status,
          ...httpFailureDiagnostic(error),
        }),
      );
    }

    res.status(status).json({
      code,
      message,
      requestId: res.locals.requestId,
      ...(issues && { issues }),
    });
  }
}
export function configure(app: INestApplication) {
  const httpAdapter = app.getHttpAdapter();
  if (typeof httpAdapter?.getInstance === "function") {
    const instance = httpAdapter.getInstance();
    if (typeof instance?.set === "function") {
      instance.set(
        "trust proxy",
        trustedProxies(process.env, loadDeploymentPolicy(process.env)),
      );
    }
  }
  app.setGlobalPrefix("api");
  app.useGlobalFilters(new ErrorFilter());
  app.use((_req: Request, res: Response, next: NextFunction) => {
    const requestId = randomUUID();
    res.locals.requestId = requestId;
    res.setHeader("x-request-id", requestId);
    res.setHeader("cache-control", "no-store");
    const started = Date.now();
    res.on("finish", () => {
      console.log(
        JSON.stringify({
          level: "info",
          event: "http",
          requestId,
          status: res.statusCode,
          durationMs: Date.now() - started,
        }),
      );
    });
    next();
  });
  if (httpAdapter instanceof ExpressAdapter) {
    const registerParsers =
      httpAdapter.registerParserMiddleware.bind(httpAdapter);
    httpAdapter.registerParserMiddleware = (prefix, rawBody) => {
      // Use Nest's init-time slot. ExpressAdapter skips its default JSON parser by name.
      httpAdapter.useBodyParser("json", rawBody ?? false, {
        limit: API_JSON_BODY_LIMIT_BYTES,
      });
      registerParsers(prefix, rawBody);
    };
  }
  // No request headers, paths, bodies or error strings are logged: credentials and sensitive content are excluded by construction.
  app.enableShutdownHooks();
}
export function document(app: INestApplication) {
  return SwaggerModule.createDocument(
    app,
    new DocumentBuilder()
      .setTitle("Nexora foundation")
      .setVersion("0.1.0")
      .build(),
    { extraModels: [ApiErrorDto] },
  );
}
