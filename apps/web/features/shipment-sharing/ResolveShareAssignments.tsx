"use client";

import { useState } from "react";
import { Button } from "@nexora/ui";
import { RetailShipmentStatusBadge } from "../retail-packages/RetailShipmentStatusBadge.tsx";
import { ArrowLeft, Check, Users, X } from "lucide-react";
import { CustomerPicker } from "../customers/CustomerPicker.tsx";
import type { Summary } from "../customers/types.ts";
import { ShareCheckbox } from "./ShareControls.tsx";
import { updateSet } from "./share-draft.ts";
import type { ShareShipment } from "./share-draft.ts";
import styles from "./sharing.module.css";

export function ResolveShareAssignments({
  shipments,
  drafts,
  edit,
  unknown,
  disabled,
  epoch,
  onBack,
}: {
  shipments: readonly ShareShipment[];
  drafts: ReadonlyMap<string, Summary>;
  edit: (value: ReadonlyMap<string, Summary>) => void;
  unknown: ReadonlySet<string>;
  disabled: boolean;
  epoch: number;
  onBack: () => void;
}) {
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [bulk, setBulk] = useState<Summary | null>(null);
  const [askReplace, setAskReplace] = useState(false);
  const eligible = shipments.filter((row) => !unknown.has(row.id));
  const checked = eligible.filter((row) => selected.has(row.id));
  function apply(replace: boolean) {
    if (!bulk || disabled) return;
    const next = new Map(drafts);
    for (const { id } of checked) {
      if (replace || !next.has(id)) next.set(id, bulk);
    }
    edit(next);
    setAskReplace(false);
  }
  return (
    <>
      <div className={styles.sectionBar}>
        <div className={styles.inline}>
          <Button variant="secondary" disabled={disabled} onClick={onBack}>
            <ArrowLeft aria-hidden="true" /> Quay lại chia sẻ
          </Button>
          <div>
            <strong>Gắn khách hàng</strong>
            <small>{shipments.length} kiện chưa liên kết khách hàng</small>
          </div>
        </div>
        <span>
          Đã chọn nháp{" "}
          <strong>
            {shipments.filter((row) => drafts.has(row.id)).length}/
            {shipments.length}
          </strong>{" "}
          kiện
        </span>
      </div>
      {checked.length > 0 && (
        <div className={styles.bulkAssignment}>
          <div className={styles.inline}>
            <Users aria-hidden="true" />
            <strong>Đã chọn {checked.length} kiện</strong>
          </div>
          <CustomerPicker
            label="Chọn khách hàng áp dụng"
            value={bulk}
            onChange={setBulk}
            sessionEpoch={epoch}
            disabled={disabled}
          />
          <div className={styles.actions}>
            <Button
              disabled={!bulk || disabled}
              onClick={() => {
                if (
                  checked.some(
                    (row) =>
                      drafts.has(row.id) && drafts.get(row.id)?.id !== bulk?.id,
                  )
                )
                  setAskReplace(true);
                else apply(false);
              }}
            >
              <Check aria-hidden="true" /> Áp dụng
            </Button>
            <Button
              variant="ghost"
              disabled={disabled}
              onClick={() => {
                setSelected(new Set());
                setAskReplace(false);
              }}
            >
              <X aria-hidden="true" /> Bỏ chọn
            </Button>
          </div>
          {askReplace && (
            <div className={styles.notice}>
              <span role="status">Một số kiện đã có lựa chọn nháp.</span>
              <div className={styles.actions}>
                <Button
                  variant="secondary"
                  onClick={() => setAskReplace(false)}
                >
                  Hủy
                </Button>
                <Button variant="secondary" onClick={() => apply(false)}>
                  Giữ lựa chọn đã có
                </Button>
                <Button onClick={() => apply(true)}>Thay lựa chọn đã có</Button>
              </div>
            </div>
          )}
        </div>
      )}
      <div className={styles.groups}>
        <div className={`${styles.assignmentRow} ${styles.tableHeader}`}>
          <ShareCheckbox
            label="Chọn tất cả kiện chưa liên kết"
            checked={eligible.length > 0 && checked.length === eligible.length}
            mixed={checked.length > 0 && checked.length < eligible.length}
            disabled={disabled || eligible.length === 0}
            onChange={(value) => {
              setSelected(
                value ? new Set(eligible.map((row) => row.id)) : new Set(),
              );
              setAskReplace(false);
            }}
          />
          <span>Mã vận đơn</span>
          <span>Sản phẩm</span>
          <span>Khách hàng</span>
        </div>
        {shipments.length === 0 && (
          <p className={styles.message}>Không còn kiện chưa liên kết.</p>
        )}
        {shipments.map((row) => {
          const guarded = unknown.has(row.id);
          const customer = drafts.get(row.id) ?? null;
          return (
            <div
              className={styles.assignmentRow}
              data-selected={selected.has(row.id)}
              key={row.id}
            >
              <ShareCheckbox
                label={`Chọn kiện ${row.trackingCode}`}
                checked={!guarded && selected.has(row.id)}
                disabled={disabled || guarded}
                onChange={(value) => {
                  setSelected(updateSet(selected, row.id, value));
                  setAskReplace(false);
                }}
              />
              <div>
                <code>{row.trackingCode}</code>
                <RetailShipmentStatusBadge
                  status={row.stage ?? null}
                  label={row.status}
                />
              </div>
              <div className={styles.identity}>
                <span title={row.productName}>{row.productName}</span>
                <small>
                  {row.packageCount} · {row.weightKg}
                </small>
              </div>
              {guarded ? (
                <small className={styles.attention}>
                  Chờ xác minh kết quả gắn khách hàng
                </small>
              ) : (
                <CustomerPicker
                  label={`Chọn khách hàng cho ${row.trackingCode}`}
                  value={customer}
                  onChange={(next) => {
                    const choices = new Map(drafts);
                    if (next) choices.set(row.id, next);
                    else choices.delete(row.id);
                    edit(choices);
                    setAskReplace(false);
                  }}
                  sessionEpoch={epoch}
                  disabled={disabled}
                />
              )}
            </div>
          );
        })}
      </div>
      <small>
        Thay đổi chỉ được lưu khi nhấn <strong>Lưu và tiếp tục</strong>. Kiện đã
        gắn khách hàng sẽ được đưa vào bản nháp chia sẻ.
      </small>
    </>
  );
}
