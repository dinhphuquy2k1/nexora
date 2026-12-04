"use client";
import { useEffect, useRef, useState } from "react";
import { getCurrentSessionEpoch } from "../../../lib/api/workspace-auth.ts";
import type { ShipmentApi } from "../api.ts";
import { ShipmentApiError } from "../errors.ts";
import type {
  AssignmentCommand,
  AssignmentResult,
  ShipmentDetail,
} from "../types.ts";
import { reconcileAssignment } from "./assignment-plan.ts";

type Recovery = {
  command: AssignmentCommand;
  conflict: boolean;
};

type State =
  | { phase: "idle" | "submitting" | "reconciling" }
  | { phase: "rejected"; message: string; inactive?: boolean; denied?: boolean }
  | {
      phase: "uncertain";
      recovery: Recovery;
      message: string;
      observed?: ShipmentDetail[];
    };

export function useCustomerAssignment(
  api: ShipmentApi,
  onSuccess: (result: AssignmentResult) => void,
  onReconcile: () => void,
) {
  const [state, setState] = useState<State>({ phase: "idle" });
  const active = useRef(false);
  const lock = useRef(false);
  const reads = useRef<AbortController | null>(null);
  const recoveryRef = useRef<Recovery | null>(null);

  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
      reads.current?.abort();
    };
  }, []);

  const isCurrent = (epoch: number) =>
    active.current && getCurrentSessionEpoch() === epoch;
  const recover = async (recovery: Recovery, epoch: number) => {
    setState({ phase: "reconciling" });
    const controller = new AbortController();
    reads.current = controller;
    const observed: ShipmentDetail[] = [];
    try {
      for (const { id } of recovery.command.shipments) {
        if (!isCurrent(epoch) || controller.signal.aborted) return;
        const item = await api.get(id, controller.signal);
        if (item.id !== id) throw Error("MALFORMED_RESPONSE");
        observed.push(item);
      }
      if (!isCurrent(epoch)) return;
      const result = reconcileAssignment(
        recovery.command,
        observed.map((row) => row.customerId),
      );
      const message = recovery.conflict
        ? "Dữ liệu liên kết đã thay đổi. Kiểm tra bản ghi mới trước khi gửi lệnh khác."
        : result === "target"
          ? "Đã kiểm tra: các kiện hiện thuộc khách hàng đích. Kết quả của lệnh trước chưa thể xác định."
          : result === "original"
            ? "Các kiện hiện vẫn giữ liên kết ban đầu. Kiểm tra lại trước khi gửi lệnh mới."
            : "Liên kết hiện tại khác với dự kiến. Kiểm tra từng kiện trước khi gửi lệnh mới.";
      setState({ phase: "uncertain", recovery, message, observed });
    } catch {
      if (isCurrent(epoch))
        setState({
          phase: "uncertain",
          recovery,
          message:
            "Chưa thể xác nhận liên kết hiện tại. Hãy kiểm tra lại dữ liệu.",
        });
    } finally {
      if (reads.current === controller) reads.current = null;
      if (isCurrent(epoch)) onReconcile();
    }
  };

  const submit = async (command: AssignmentCommand) => {
    if (lock.current || recoveryRef.current) return;
    lock.current = true;
    const epoch = getCurrentSessionEpoch();
    setState({ phase: "submitting" });
    try {
      const result = await api.assignCustomer(command);
      if (isCurrent(epoch)) {
        setState({ phase: "idle" });
        onSuccess(result);
      }
    } catch (error) {
      if (!isCurrent(epoch)) return;
      const failure = error instanceof ShipmentApiError ? error : null;
      if (failure?.status === 409 && failure.code === "CUSTOMER_INACTIVE") {
        setState({
          phase: "rejected",
          inactive: true,
          message: "Khách hàng đích đã ngừng hoạt động. Chọn khách hàng khác.",
        });
      } else if (
        !failure ||
        failure.status >= 500 ||
        failure.status === 408 ||
        failure.status === 404 ||
        (failure.status === 409 &&
          (failure.code === "SHIPMENT_CUSTOMER_ASSIGNMENT_CONFLICT" ||
            failure.code === "CUSTOMER_REASSIGNMENT_CONFIRMATION_REQUIRED"))
      ) {
        const recovery = {
          command,
          conflict: failure?.status === 409 || failure?.status === 404,
        };
        recoveryRef.current = recovery;
        await recover(recovery, epoch);
      } else {
        setState({
          phase: "rejected",
          denied: failure.status === 401 || failure.status === 403,
          message:
            failure.status === 401
              ? "Phiên đăng nhập đã hết hạn."
              : failure.status === 403
                ? "Yêu cầu bị từ chối."
                : failure.status === 429
                  ? "Có quá nhiều yêu cầu. Vui lòng chờ trước khi thử lại."
                  : "Yêu cầu gắn khách hàng không được chấp nhận.",
        });
      }
    } finally {
      lock.current = false;
    }
  };

  const retryRead = async () => {
    if (lock.current || !recoveryRef.current) return;
    lock.current = true;
    try {
      await recover(recoveryRef.current, getCurrentSessionEpoch());
    } finally {
      lock.current = false;
    }
  };

  return {
    state,
    submit,
    retryRead,
    clearRejected: () => {
      if (!lock.current && state.phase === "rejected")
        setState({ phase: "idle" });
    },
    locked: () => lock.current || recoveryRef.current !== null,
    review: () => {
      if (state.phase !== "uncertain" || !state.observed || lock.current)
        return null;
      recoveryRef.current = null;
      setState({ phase: "idle" });
      return state.observed;
    },
  };
}
