"use client";

import { useToast } from "@nexora/ui";
import { useCallback, useId, useLayoutEffect, useRef, useState } from "react";
import { getCurrentSessionEpoch } from "../../lib/api/workspace-auth.ts";
import {
  checkedShareIds,
  isConfirmedShareExpiry,
  shareReadStatus,
} from "./read-customer-share-source.ts";
import {
  computeShareDraft,
  createShareDraft,
  shareEntryIds,
  type ShareEntry,
  type ShareSource,
} from "./share-draft.ts";

const preparationDeadlineMs = 20_000;
const readFailureMessage = "Chưa thể tải dữ liệu chia sẻ. Vui lòng thử lại.";

type Scope = object | string;
type SourceReader = (
  ids: readonly string[],
  signal: AbortSignal,
) => Promise<ShareSource>;

type Opening = {
  entry: ShareEntry;
  trigger: HTMLButtonElement;
  epoch: number;
  pathname: string;
  admission: object;
  scope: Scope;
  controller: AbortController;
  deadline?: ReturnType<typeof setTimeout>;
};
type PreparationState =
  | { status: "preparing"; opening: Opening }
  | { status: "open"; opening: Opening; source: ShareSource }
  | null;

function isVisibleTrigger(trigger: HTMLButtonElement) {
  return (
    trigger.isConnected &&
    trigger.getClientRects().length > 0 &&
    getComputedStyle(trigger).visibility === "visible" &&
    !trigger.closest("[inert], [aria-hidden=true]")
  );
}

function inWorkspace(opening: Opening) {
  return (
    opening.epoch === getCurrentSessionEpoch() &&
    opening.pathname === location.pathname
  );
}

export function useSharePreparation({
  admission,
  scope,
  readSource,
  canComplete,
  onPrepared,
}: {
  admission: object | null;
  scope: Scope | null;
  readSource: SourceReader;
  canComplete: () => boolean;
  onPrepared?: (source: ShareSource, epoch: number) => void;
}) {
  const [state, setState] = useState<PreparationState>(null);
  const operation = useRef<Opening | null>(null);
  const restoreAfterClear = useRef<Opening | null>(null);
  const latest = useRef({
    admission,
    scope,
    canComplete,
    onPrepared,
  });
  const toast = useToast();
  const feedbackId = useId();
  const isReserved = useCallback(() => operation.current !== null, []);

  function clear(opening: Opening, restoreFocus = false) {
    if (operation.current !== opening) return;
    operation.current = null;
    clearTimeout(opening.deadline);
    opening.controller.abort();
    if (restoreFocus) restoreAfterClear.current = opening;
    setState(null);
  }

  useLayoutEffect(() => {
    if (state || !restoreAfterClear.current) return;
    const opening = restoreAfterClear.current;
    restoreAfterClear.current = null;
    if (
      !operation.current &&
      inWorkspace(opening) &&
      document.activeElement === document.body &&
      isVisibleTrigger(opening.trigger) &&
      !opening.trigger.disabled
    )
      opening.trigger.focus({ preventScroll: true });
  }, [state]);

  useLayoutEffect(() => {
    latest.current = { admission, scope, canComplete, onPrepared };
    if (!state) return;
    const { opening } = state;
    if (
      opening.scope !== scope ||
      !inWorkspace(opening) ||
      (state.status === "preparing" && opening.admission !== admission)
    )
      clear(opening);
  });

  useLayoutEffect(
    () => () => {
      const opening = operation.current;
      operation.current = null;
      restoreAfterClear.current = null;
      clearTimeout(opening?.deadline);
      opening?.controller.abort();
    },
    [],
  );

  function owns(opening: Opening) {
    const live = latest.current;
    return (
      operation.current === opening &&
      !opening.controller.signal.aborted &&
      opening.admission === live.admission &&
      opening.scope === live.scope &&
      inWorkspace(opening) &&
      isVisibleTrigger(opening.trigger) &&
      !document.querySelector("dialog[open]") &&
      live.canComplete()
    );
  }

  async function prepare(opening: Opening, ids: readonly string[]) {
    try {
      const source = await readSource(ids, opening.controller.signal);
      if (!owns(opening)) {
        clear(opening);
        return;
      }
      clearTimeout(opening.deadline);
      const { groups, unlinked } = computeShareDraft(
        opening.entry,
        source,
        createShareDraft(),
        Date.now(),
      );
      if (groups.length || unlinked.length) {
        latest.current.onPrepared?.(source, opening.epoch);
        setState({ status: "open", opening, source });
        return;
      }
      toast.enqueue({
        id: feedbackId,
        tone: "error",
        message: source.readFailed
          ? readFailureMessage
          : "Dữ liệu đã chọn không còn khả dụng để chia sẻ.",
      });
    } catch (error) {
      if (owns(opening) && !isConfirmedShareExpiry(error)) {
        const status = shareReadStatus(error);
        toast.enqueue({
          id: feedbackId,
          tone: "error",
          message:
            status === 403
              ? "Bạn không còn quyền xem dữ liệu đã chọn."
              : status === 429
                ? "Có quá nhiều yêu cầu chia sẻ. Vui lòng thử lại sau."
                : readFailureMessage,
        });
      }
    }
    clear(opening, owns(opening));
  }

  function start(entry: ShareEntry, trigger: HTMLButtonElement) {
    if (
      operation.current ||
      admission === null ||
      scope === null ||
      !isVisibleTrigger(trigger) ||
      trigger.disabled ||
      document.querySelector("dialog[open]")
    )
      return;
    const selection = shareEntryIds(entry);
    if (!selection.length) return;
    const ids = checkedShareIds(selection);
    const opening: Opening = {
      entry:
        entry.mode === "customers"
          ? { mode: entry.mode, customerIds: ids }
          : { mode: entry.mode, shipmentIds: ids },
      trigger,
      epoch: getCurrentSessionEpoch(),
      pathname: location.pathname,
      admission,
      scope,
      controller: new AbortController(),
    };
    operation.current = opening;
    toast.dismiss(feedbackId);
    setState({ status: "preparing", opening });
    opening.deadline = setTimeout(() => {
      if (owns(opening))
        toast.enqueue({
          id: feedbackId,
          tone: "error",
          message:
            "Chuẩn bị dữ liệu chia sẻ mất nhiều thời gian hơn dự kiến. Vui lòng thử lại hoặc chia lựa chọn thành các nhóm tối đa 50 mục.",
        });
      clear(opening, owns(opening));
    }, preparationDeadlineMs);
    void prepare(opening, ids);
  }

  return {
    start,
    isReserved,
    pending: state?.status === "preparing" ? state.opening : null,
    session:
      state?.status === "open" && state.opening.scope === scope ? state : null,
    cancel: () => {
      if (state?.status !== "preparing" || operation.current !== state.opening)
        return;
      clear(state.opening, true);
    },
    close: () => {
      if (state?.status === "open") clear(state.opening);
    },
  };
}
