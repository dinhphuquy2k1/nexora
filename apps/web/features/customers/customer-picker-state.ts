import { CustomerInputLimits, CustomerStatus } from "@nexora/shared";
import type { SearchableComboboxStatus } from "@nexora/ui";
import type { CustomerPage, Query, Summary } from "./types.ts";

export const CUSTOMER_PICKER_PAGE_SIZE = 20;
export const CUSTOMER_PICKER_DEBOUNCE_MS = 300;
export const PAGINATION_ERROR_MESSAGE =
  "Không có thêm dữ liệu mới hoặc thông tin phân trang đã thay đổi.";
export const DATASET_CHANGED_ERROR_MESSAGE =
  "Danh sách khách hàng đã thay đổi. Vui lòng thử lại để tải dữ liệu mới nhất.";

export type AppendRecovery = "retry-page" | "refresh-dataset";

export type RequestIdentity = {
  readonly generation: number;
  readonly requestId: number;
};

export type DatasetIdentity = {
  readonly sessionId: number;
  readonly generation: number;
  readonly datasetKey: string;
};

export type AppendIntent = DatasetIdentity & {
  readonly datasetQuery: string;
  readonly expectedPage: number;
  readonly attempt: number;
  readonly mode: "load-more" | "retry";
  readonly recovery: AppendRecovery | null;
  readonly intentKey: string;
};

export type InitialRetryIntent = DatasetIdentity & {
  readonly datasetQuery: string;
  readonly requestId: number;
  readonly intentKey: string;
};

export interface CustomerPickerReadResult {
  readonly customers: CustomerPage["customers"];
  readonly pagination: CustomerPage["pagination"];
}

export interface CustomerPickerReadApi {
  readonly list: (
    query: Query,
    signal?: AbortSignal,
  ) => Promise<CustomerPickerReadResult>;
}

export interface CustomerPickerReadState {
  readonly sessionId: number;
  readonly generation: number;
  readonly requestId: number;
  readonly active: boolean;
  readonly datasetSessionEpoch: number | string | undefined;
  readonly datasetQuery: string;
  readonly items: readonly Summary[];
  readonly total: number | undefined;
  readonly nextPage: number | null;
  readonly status: SearchableComboboxStatus;
  readonly appendKind: "idle" | "loading-more" | "load-more-error" | "complete";
  readonly appendErrorMessage: string | null;
  readonly appendRecovery: AppendRecovery | null;
  readonly appendAttempt: number;
}

export interface RuntimeCoordinator {
  mounted: boolean;
  isActive: boolean;
  sessionId: number;
  generation: number;
  requestId: number;
  sessionEpoch: number | string | undefined;
  datasetQuery: string;
  datasetKey: string;
  scheduledGeneration: number;
  hasActiveEntered: boolean;
  activeOwner: RequestIdentity | null;
  controller: AbortController | null;
  timer: ReturnType<typeof setTimeout> | null;
  consumedIntents: Set<string>;
}

export const EMPTY_ITEMS: readonly Summary[] = [];

export function normalizeCustomerSearchQuery(raw: string): string {
  return raw.trim();
}

export function buildCustomerListQuery(
  normalizedQuery: string,
  page: number,
  pageSize = CUSTOMER_PICKER_PAGE_SIZE,
): Query {
  return normalizedQuery
    ? {
        q: normalizedQuery,
        status: CustomerStatus.ACTIVE,
        page,
        pageSize,
      }
    : {
        status: CustomerStatus.ACTIVE,
        page,
        pageSize,
      };
}

export function buildCustomerDatasetKey(
  sessionId: number,
  generation: number,
  normalizedQuery: string,
): string {
  return `customer-picker:${sessionId}:${generation}:${normalizedQuery}`;
}

export function isCustomerQueryTooLong(normalizedQuery: string): boolean {
  return normalizedQuery.length > CustomerInputLimits.QUERY_TEXT;
}

export function buildAppendIntentKey(
  generation: number,
  expectedPage: number,
  attempt: number,
  mode: "load-more" | "retry",
  recovery: AppendRecovery | null,
): string {
  return `append:${generation}:${expectedPage}:${attempt}:${mode}:${recovery ?? "none"}`;
}

export function buildInitialRetryIntentKey(
  generation: number,
  requestId: number,
): string {
  return `initial-retry:${generation}:${requestId}`;
}

export function createIdlePickerState(
  sessionId = 0,
  generation = 0,
  datasetSessionEpoch: number | string | undefined = undefined,
  datasetQuery = "",
  requestId = 0,
): CustomerPickerReadState {
  return {
    sessionId,
    generation,
    requestId,
    active: false,
    datasetSessionEpoch,
    datasetQuery,
    items: EMPTY_ITEMS,
    total: undefined,
    nextPage: null,
    status: { kind: "idle" },
    appendKind: "idle",
    appendErrorMessage: null,
    appendRecovery: null,
    appendAttempt: 0,
  };
}

export function createLoadingPickerState(
  sessionId: number,
  generation: number,
  datasetSessionEpoch: number | string | undefined,
  datasetQuery: string,
  requestId: number,
): CustomerPickerReadState {
  return {
    sessionId,
    generation,
    requestId,
    active: true,
    datasetSessionEpoch,
    datasetQuery,
    items: EMPTY_ITEMS,
    total: undefined,
    nextPage: null,
    status: { kind: "loading" },
    appendKind: "idle",
    appendErrorMessage: null,
    appendRecovery: null,
    appendAttempt: 0,
  };
}

export function createAppendFailure(
  previous: CustomerPickerReadState,
  recovery: AppendRecovery,
  message: string,
): CustomerPickerReadState {
  return {
    ...previous,
    appendKind: "load-more-error",
    appendErrorMessage: message,
    appendRecovery: recovery,
    appendAttempt: previous.appendAttempt + 1,
  };
}

export function dedupeCustomersById(
  existing: readonly Summary[],
  incoming: readonly Summary[],
): { items: Summary[]; addedCount: number } {
  const seen = new Set<string>(existing.map((item) => item.id));
  const merged = [...existing];
  let addedCount = 0;

  for (const item of incoming) {
    if (seen.has(item.id)) {
      continue;
    }
    seen.add(item.id);
    merged.push(item);
    addedCount += 1;
  }

  return { items: merged, addedCount };
}

function expectedTotalPages(total: number, pageSize: number): number {
  if (total === 0) return 0;
  return Math.ceil(total / pageSize);
}

function isPageEnvelopeValid(
  result: CustomerPickerReadResult,
  expectedPage: number,
  expectedPageSize: number,
): boolean {
  const { customers, pagination } = result;
  if (
    pagination.page !== expectedPage ||
    pagination.pageSize !== expectedPageSize ||
    customers.length > pagination.pageSize ||
    pagination.totalPages !==
      expectedTotalPages(pagination.total, pagination.pageSize)
  ) {
    return false;
  }
  if (customers.length > 0 && pagination.total === 0) {
    return false;
  }
  return true;
}

export function applyInitialPageResult(
  previous: CustomerPickerReadState,
  result: CustomerPickerReadResult,
  expectedPageSize = CUSTOMER_PICKER_PAGE_SIZE,
): CustomerPickerReadState {
  const { customers, pagination } = result;

  if (!isPageEnvelopeValid(result, 1, expectedPageSize)) {
    return {
      ...previous,
      items: EMPTY_ITEMS,
      total: undefined,
      nextPage: null,
      status: {
        kind: "error",
        message: "Dữ liệu phân trang khách hàng không hợp lệ.",
      },
      appendKind: "idle",
      appendErrorMessage: null,
      appendRecovery: null,
    };
  }

  const { items: uniqueItems } = dedupeCustomersById(EMPTY_ITEMS, customers);
  if (uniqueItems.length === 0) {
    if (pagination.total > 0 || pagination.totalPages > 0) {
      return {
        ...previous,
        items: EMPTY_ITEMS,
        total: undefined,
        nextPage: null,
        status: {
          kind: "error",
          message: "Dữ liệu phân trang khách hàng không đồng nhất.",
        },
        appendKind: "idle",
        appendErrorMessage: null,
        appendRecovery: null,
      };
    }

    const emptyMessage = previous.datasetQuery
      ? "Không tìm thấy khách hàng phù hợp."
      : "Chưa có khách hàng đang hoạt động.";

    return {
      ...previous,
      items: EMPTY_ITEMS,
      total: 0,
      nextPage: null,
      status: {
        kind: "empty",
        message: emptyMessage,
      },
      appendKind: "complete",
      appendErrorMessage: null,
      appendRecovery: null,
    };
  }

  const isTerminalShort =
    pagination.page === pagination.totalPages &&
    uniqueItems.length !== pagination.total;
  if (uniqueItems.length > pagination.total || isTerminalShort) {
    return {
      ...previous,
      items: EMPTY_ITEMS,
      total: undefined,
      nextPage: null,
      status: {
        kind: "error",
        message: "Dữ liệu phân trang khách hàng không đồng nhất.",
      },
      appendKind: "idle",
      appendErrorMessage: null,
      appendRecovery: null,
    };
  }

  const hasMore =
    pagination.page < pagination.totalPages &&
    uniqueItems.length < pagination.total;

  return {
    ...previous,
    items: uniqueItems,
    total: pagination.total,
    nextPage: hasMore ? 2 : null,
    status: { kind: "ready" },
    appendKind: hasMore ? "idle" : "complete",
    appendErrorMessage: null,
    appendRecovery: null,
    appendAttempt: hasMore ? 1 : 0,
  };
}

export function applyAppendPageResult(
  previous: CustomerPickerReadState,
  expectedPage: number,
  result: CustomerPickerReadResult,
  expectedPageSize = CUSTOMER_PICKER_PAGE_SIZE,
): CustomerPickerReadState {
  const { customers, pagination } = result;
  if (!isPageEnvelopeValid(result, expectedPage, expectedPageSize)) {
    // Retryable transport/envelope mismatch preserves accepted dataset and retries same page.
    return createAppendFailure(
      previous,
      "retry-page",
      PAGINATION_ERROR_MESSAGE,
    );
  }

  const { items: candidateItems, addedCount } = dedupeCustomersById(
    previous.items,
    customers,
  );

  const countOverTotal = candidateItems.length > pagination.total;
  const pageOutOfRange = pagination.page > pagination.totalPages;
  const noProgress = customers.length === 0 || addedCount === 0;
  const terminalIncomplete =
    pagination.page === pagination.totalPages &&
    candidateItems.length < pagination.total;

  if (countOverTotal || pageOutOfRange || noProgress || terminalIncomplete) {
    // Validate-before-commit: drifted/shrunk/exhausted datasets require explicit page-1 refresh.
    return createAppendFailure(
      previous,
      "refresh-dataset",
      DATASET_CHANGED_ERROR_MESSAGE,
    );
  }

  const hasMore = pagination.page < pagination.totalPages;

  return {
    ...previous,
    items: candidateItems,
    total: pagination.total,
    nextPage: hasMore ? expectedPage + 1 : null,
    appendKind: hasMore ? "idle" : "complete",
    appendErrorMessage: null,
    appendRecovery: null,
    appendAttempt: hasMore
      ? previous.appendAttempt + 1
      : previous.appendAttempt,
  };
}

export function computeEffectivePickerActive({
  isActive,
  state,
  sessionEpoch,
  normalizedQuery,
}: {
  isActive: boolean;
  state: CustomerPickerReadState;
  sessionEpoch: number | string | undefined;
  normalizedQuery: string;
}): boolean {
  return (
    isActive &&
    state.active &&
    Object.is(state.datasetSessionEpoch, sessionEpoch) &&
    state.datasetQuery === normalizedQuery
  );
}

export function createPickerCoordinator(
  sessionEpoch: number | string | undefined,
  initialQuery = "",
): RuntimeCoordinator {
  return {
    mounted: true,
    isActive: false,
    sessionId: 0,
    generation: 0,
    requestId: 0,
    sessionEpoch,
    datasetQuery: initialQuery,
    datasetKey: buildCustomerDatasetKey(0, 0, initialQuery),
    scheduledGeneration: -1,
    hasActiveEntered: false,
    activeOwner: null,
    controller: null,
    timer: null,
    consumedIntents: new Set<string>(),
  };
}

export function isAuthorizedOwner(
  coordinator: RuntimeCoordinator,
  owner: RequestIdentity,
): boolean {
  return (
    coordinator.mounted &&
    coordinator.generation === owner.generation &&
    coordinator.activeOwner?.generation === owner.generation &&
    coordinator.activeOwner?.requestId === owner.requestId
  );
}

function matchesDatasetContext(
  coordinator: RuntimeCoordinator,
  state: CustomerPickerReadState,
  intent: DatasetIdentity & { readonly datasetQuery: string },
): boolean {
  return (
    coordinator.sessionId === intent.sessionId &&
    coordinator.generation === intent.generation &&
    coordinator.datasetKey === intent.datasetKey &&
    coordinator.datasetQuery === intent.datasetQuery &&
    state.sessionId === intent.sessionId &&
    state.generation === intent.generation &&
    state.datasetQuery === intent.datasetQuery &&
    Object.is(state.datasetSessionEpoch, coordinator.sessionEpoch)
  );
}

export function canAcceptAppendIntent(
  coordinator: RuntimeCoordinator,
  state: CustomerPickerReadState,
  isActive: boolean,
  intent: AppendIntent,
): boolean {
  if (
    !coordinator.mounted ||
    !coordinator.isActive ||
    !isActive ||
    !state.active ||
    state.status.kind !== "ready" ||
    coordinator.activeOwner !== null ||
    coordinator.consumedIntents.has(intent.intentKey) ||
    !matchesDatasetContext(coordinator, state, intent) ||
    state.nextPage !== intent.expectedPage ||
    state.appendAttempt !== intent.attempt
  ) {
    return false;
  }

  if (intent.mode === "retry") {
    return (
      state.appendKind === "load-more-error" &&
      intent.recovery !== null &&
      state.appendRecovery === intent.recovery
    );
  }
  return (
    state.appendKind === "idle" &&
    state.appendRecovery === null &&
    intent.recovery === null
  );
}

export function canAcceptInitialRetryIntent(
  coordinator: RuntimeCoordinator,
  state: CustomerPickerReadState,
  isActive: boolean,
  intent: InitialRetryIntent,
): boolean {
  return (
    coordinator.mounted &&
    coordinator.isActive &&
    isActive &&
    state.active &&
    !isCustomerQueryTooLong(intent.datasetQuery) &&
    state.status.kind === "error" &&
    coordinator.activeOwner === null &&
    !coordinator.consumedIntents.has(intent.intentKey) &&
    matchesDatasetContext(coordinator, state, intent) &&
    state.requestId === intent.requestId
  );
}
