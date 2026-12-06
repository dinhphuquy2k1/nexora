// Isolated React 19 StrictMode browser fixture for NEXORA-080 Task 02 acceptance; never imported in production routes.
import { StrictMode, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import { createNexoraClient } from "@nexora/sdk";
import { Button, ToastProvider } from "@nexora/ui";
import "../../styles/globals.css";
import { CustomerPicker } from "../../features/customers/CustomerPicker";
import { createCustomerApi } from "../../features/customers/api";
import type { CustomerPickerReadApi } from "../../features/customers/useCustomerPickerRead";
import type { Summary } from "../../features/customers/types";
import { RetailPackageDialog } from "../../features/retail-packages/RetailPackageDialog";

function CustomerPickerHarness() {
  const initialParams = useMemo(() => {
    const params = new URLSearchParams(window.location.search);
    return {
      dialogOpen: params.get("dialogOpen") !== "0",
      initialOpen: params.get("initialOpen") === "1",
      autoFocus: params.get("autoFocus") === "1",
      disabled: params.get("disabled") === "1",
      nonCancellable: params.get("transport") === "non-cancellable",
    };
  }, []);

  const [dialogOpen, setDialogOpen] = useState(initialParams.dialogOpen);
  const [disabled, setDisabled] = useState(initialParams.disabled);
  const [nonCancellable, setNonCancellable] = useState(
    initialParams.nonCancellable,
  );
  const [sessionEpoch, setSessionEpoch] = useState(1);
  const [selected, setSelected] = useState<Summary | null>(null);
  const [changeLog, setChangeLog] = useState<string[]>([]);
  const [submitCount, setSubmitCount] = useState(0);

  const nonCancellableApi = useMemo<CustomerPickerReadApi>(() => {
    const httpApi = createCustomerApi(
      createNexoraClient(window.location.origin),
    );
    return {
      list(query) {
        return httpApi.list(query);
      },
    };
  }, []);

  function handleSelect(next: Summary | null) {
    setSelected(next);
    setChangeLog((prev) => [...prev, next?.id ?? "null"]);
  }

  return (
    <main>
      {!dialogOpen && (
        <Button
          type="button"
          data-picker-open-dialog
          onClick={() => setDialogOpen(true)}
        >
          Mở modal
        </Button>
      )}

      {dialogOpen && (
        <RetailPackageDialog
          label="Gắn khách hàng"
          size="compact"
          onClose={() => setDialogOpen(false)}
        >
          <div>
            <Button
              type="button"
              data-picker-toggle-dialog
              onClick={() => setDialogOpen(false)}
            >
              Đóng modal
            </Button>
            <Button
              type="button"
              data-picker-reopen-session
              onClick={() => {
                setSessionEpoch((prev) => prev + 1);
                setDialogOpen(true);
              }}
            >
              Mở phiên mới
            </Button>
            <Button
              type="button"
              data-picker-toggle-disabled
              onClick={() => setDisabled((prev) => !prev)}
            >
              {disabled ? "Mở khóa chọn" : "Khóa chọn"}
            </Button>
            <Button
              type="button"
              data-picker-toggle-noncancellable
              onClick={() => setNonCancellable((prev) => !prev)}
            >
              {nonCancellable ? "Cancellable HTTP" : "Non-cancellable HTTP"}
            </Button>
            <Button
              type="button"
              data-picker-clear-selection
              onClick={() => handleSelect(null)}
            >
              Xóa lựa chọn
            </Button>
          </div>
          <form
            data-picker-form
            onSubmit={(event) => {
              event.preventDefault();
              setSubmitCount((prev) => prev + 1);
            }}
          >
            <CustomerPicker
              id="prod-customer-picker"
              name="customerId"
              label="Khách hàng cần liên kết"
              value={selected}
              onChange={handleSelect}
              disabled={disabled}
              required
              autoFocus={initialParams.autoFocus}
              initialOpen={initialParams.initialOpen}
              sessionEpoch={sessionEpoch}
              api={nonCancellable ? nonCancellableApi : undefined}
            />
            <Button type="submit" data-picker-submit>
              Xác nhận
            </Button>
          </form>
        </RetailPackageDialog>
      )}

      <pre data-picker-fixture-state>
        {JSON.stringify({
          dialogOpen,
          disabled,
          nonCancellable,
          sessionEpoch,
          selectedId: selected?.id ?? null,
          selectedCode: selected?.code ?? null,
          selectedName: selected?.name ?? null,
          changeLog,
          submitCount,
        })}
      </pre>
    </main>
  );
}

createRoot(document.getElementById("fixture-root")!).render(
  <StrictMode>
    <ToastProvider>
      <CustomerPickerHarness />
    </ToastProvider>
  </StrictMode>,
);
