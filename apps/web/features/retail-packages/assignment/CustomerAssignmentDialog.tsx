"use client";
import {
  Button,
  Checkbox,
  Overlay,
  Select,
  TextInput,
  useToast,
} from "@nexora/ui";
import { useId, useState } from "react";
import { CustomerPicker } from "../../customers/CustomerPicker.tsx";
import type { Summary } from "../../customers/types.ts";
import type { ShipmentApi } from "../api.ts";
import type { AssignmentResult } from "../types.ts";
import {
  assignmentCommand,
  assignmentPlan,
  type AssignmentMode,
  type AssignmentShipmentSnapshot,
} from "./assignment-plan.ts";
import { useCustomerAssignment } from "./useCustomerAssignment.ts";
import styles from "./CustomerAssignment.module.css";

export function CustomerAssignmentDialog({
  shipments,
  currentRows,
  bulk,
  api,
  onDismiss,
  onSuccess,
  onReconcile,
}: {
  shipments: readonly AssignmentShipmentSnapshot[];
  currentRows: readonly AssignmentShipmentSnapshot[];
  bulk: boolean;
  api: ShipmentApi;
  onDismiss: () => void;
  onSuccess: (result: AssignmentResult) => void;
  onReconcile: () => void;
}) {
  const [rows, setRows] = useState(shipments);
  const [removed, setRemoved] = useState<string[]>([]);
  const [target, setTarget] = useState<Summary | null>(null);
  const [mode, setMode] = useState<AssignmentMode>(
    bulk ? "unassigned-only" : "assign-and-reassign",
  );
  const [confirmation, setConfirmation] = useState("");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const [pickerRevision, setPickerRevision] = useState(0);
  const toast = useToast();
  const toastId = useId();
  const mutation = useCustomerAssignment(
    api,
    (result) => {
      toast.enqueue({
        id: toastId,
        tone: "success",
        message: `Đã cập nhật ${result.updatedCount} kiện. Gắn mới ${result.assignedCount}, thay đổi ${result.reassignedCount}, giữ nguyên ${result.unchangedCount}.`,
      });
      onSuccess(result);
    },
    onReconcile,
  );
  const { state } = mutation;
  const busy = state.phase === "submitting" || state.phase === "reconciling";
  const inactive = state.phase === "rejected" && state.inactive;
  const locked =
    busy ||
    state.phase === "uncertain" ||
    (state.phase === "rejected" && state.denied);
  const draft = rows.filter(({ id }) => !removed.includes(id));
  const plan = target ? assignmentPlan(draft, target.id, mode) : null;
  const required =
    mode === "assign-and-reassign" && Boolean(plan?.reassigned.length);
  const currentById = new Map(currentRows.map((row) => [row.id, row]));
  const changed = draft.some((row) => {
    const latest = currentById.get(row.id);
    return (
      latest !== undefined &&
      latest.expectedCustomerId !== row.expectedCustomerId
    );
  });
  const command =
    plan && !inactive && !locked && !changed
      ? assignmentCommand(plan, confirmation)
      : null;
  const title = bulk
    ? "Gắn khách hàng hàng loạt"
    : shipments[0]?.expectedCustomerId
      ? "Thay đổi khách hàng"
      : "Gắn khách hàng";
  const group = ({ expectedCustomerId }: AssignmentShipmentSnapshot) =>
    expectedCustomerId === null
      ? "assign"
      : expectedCustomerId === target?.id
        ? "unchanged"
        : "reassign";
  const term = search.trim().toLocaleLowerCase();
  const visible = draft.filter(
    (row) =>
      (filter === "all" || group(row) === filter) &&
      (row.trackingCode.toLocaleLowerCase().includes(term) ||
        row.productName.toLocaleLowerCase().includes(term)),
  );
  const dismiss = () => {
    if (!mutation.locked()) onDismiss();
  };

  return (
    <Overlay open label={title} onDismiss={dismiss} className={styles.dialog}>
      <header className={styles.header}>
        <h2>{title}</h2>
        {bulk ? (
          <p>{shipments.length} kiện được chọn từ danh sách</p>
        ) : (
          <p>
            {rows[0]?.trackingCode} · {rows[0]?.productName} · Khách hàng hiện
            tại: {rows[0]?.currentCustomer?.name ?? "Chưa liên kết"}
          </p>
        )}
      </header>
      <div className={styles.body}>
        <CustomerPicker
          value={inactive ? null : target}
          disabled={locked}
          revision={pickerRevision + (inactive ? 1 : 0)}
          excludedCustomerId={
            !bulk ? (rows[0]?.expectedCustomerId ?? undefined) : undefined
          }
          onChange={(customer) => {
            if (inactive && target?.id === customer.id) return;
            setPickerRevision(pickerRevision + (inactive ? 2 : 0));
            setTarget(customer);
            setConfirmation("");
            mutation.clearRejected();
          }}
        />
        {target && !inactive && (
          <p>
            Khách hàng mới: <strong>{target.name}</strong> · {target.code}
          </p>
        )}
        {bulk && (
          <>
            <label>
              Chế độ cập nhật
              <Select
                aria-label="Chế độ cập nhật"
                disabled={locked}
                value={mode}
                onChange={(event) => {
                  setMode(
                    event.target.value === "assign-and-reassign"
                      ? "assign-and-reassign"
                      : "unassigned-only",
                  );
                  setConfirmation("");
                }}
              >
                <option value="unassigned-only">
                  Chỉ gắn kiện chưa có khách hàng
                </option>
                <option value="assign-and-reassign">
                  Gắn mới và thay đổi khách hàng
                </option>
              </Select>
            </label>
            {plan && (
              <p>
                Gắn mới {plan.assigned.length} · Thay đổi{" "}
                {plan.reassigned.length} · Giữ nguyên {plan.unchanged.length} ·
                Gửi {plan.submitted.length} · Không gửi {plan.skipped.length}
              </p>
            )}
            <div className={styles.actions}>
              <TextInput
                aria-label="Tìm trong kiện đã chọn"
                placeholder="Mã vận đơn hoặc sản phẩm"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              <Select
                aria-label="Lọc danh sách kiểm tra"
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
              >
                <option value="all">Tất cả</option>
                <option value="assign">Gắn mới</option>
                <option value="reassign">Thay đổi</option>
                <option value="unchanged">Giữ nguyên</option>
              </Select>
            </div>
            <ul className={styles.shipments}>
              {visible.map((row) => (
                <li key={row.id}>
                  <span>
                    <strong>{row.trackingCode}</strong> · {row.productName} ·{" "}
                    {row.currentCustomer?.name ?? "Chưa liên kết"}
                  </span>
                  <Button
                    disabled={locked}
                    aria-label={`Bỏ kiện ${row.trackingCode} khỏi bản xem trước`}
                    onClick={() => {
                      setRemoved([...removed, row.id]);
                      setConfirmation("");
                    }}
                  >
                    Bỏ
                  </Button>
                </li>
              ))}
            </ul>
            {removed.length > 0 && (
              <Button
                disabled={locked}
                onClick={() => {
                  setRemoved(removed.slice(0, -1));
                  setConfirmation("");
                }}
              >
                Hoàn tác lần bỏ gần nhất
              </Button>
            )}
          </>
        )}
        {changed && !locked && (
          <div role="alert">
            Liên kết trên danh sách đã thay đổi. Kiểm tra dữ liệu mới trước khi
            tiếp tục.
            <Button
              onClick={() => {
                setRows(rows.map((row) => currentById.get(row.id) ?? row));
                setConfirmation("");
              }}
            >
              Xem lại liên kết hiện tại
            </Button>
          </div>
        )}
        {required && plan && (
          <label className={styles.confirm}>
            <Checkbox
              disabled={locked}
              checked={confirmation === plan.key}
              onChange={(e) =>
                setConfirmation(e.target.checked ? plan.key : "")
              }
            />
            Xác nhận chuyển {plan.reassigned.length} kiện sang khách hàng mới.
          </label>
        )}
        {target && !plan?.submitted.length && (
          <p>Không có kiện nào cần cập nhật trong chế độ đã chọn.</p>
        )}
        {busy && (
          <p role="status">
            {state.phase === "submitting"
              ? "Đang gửi yêu cầu…"
              : "Đang kiểm tra liên kết hiện tại…"}
          </p>
        )}
        {(state.phase === "uncertain" || state.phase === "rejected") && (
          <p role="alert">{state.message}</p>
        )}
        {state.phase === "uncertain" && (
          <>
            {state.observed && (
              <ul>
                {state.observed.map((row) => (
                  <li key={row.id}>
                    {row.trackingCode} · {row.customer?.name ?? "Chưa liên kết"}
                  </li>
                ))}
              </ul>
            )}
            <Button onClick={() => void mutation.retryRead()}>
              Kiểm tra lại dữ liệu
            </Button>
            {state.observed && (
              <Button
                onClick={() => {
                  const observed = mutation.review();
                  if (!observed) return;
                  const byId = new Map(observed.map((row) => [row.id, row]));
                  setRows(
                    rows.map((row) => {
                      const current = byId.get(row.id);
                      return current
                        ? {
                            ...row,
                            expectedCustomerId: current.customerId,
                            currentCustomer: current.customer,
                          }
                        : row;
                    }),
                  );
                  setConfirmation("");
                }}
              >
                Dùng dữ liệu vừa kiểm tra để xem lại
              </Button>
            )}
          </>
        )}
      </div>
      <footer className={styles.footer}>
        <Button
          variant="secondary"
          disabled={busy || (state.phase === "uncertain" && !state.observed)}
          onClick={() => {
            if (state.phase === "uncertain" && !busy) onDismiss();
            else dismiss();
          }}
        >
          {state.phase === "uncertain" ? "Đóng" : "Hủy"}
        </Button>
        <Button
          disabled={!command}
          onClick={() => {
            if (command) void mutation.submit(command);
          }}
        >
          {bulk ? `Cập nhật ${plan?.submitted.length ?? 0} kiện` : title}
        </Button>
      </footer>
    </Overlay>
  );
}
