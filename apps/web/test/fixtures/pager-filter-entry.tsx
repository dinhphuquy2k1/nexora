// Isolated actual-component browser fixture; never imported by product routes.
import { StrictMode, useRef, useState } from "react";
import {
  Button,
  buttonClassName,
  Checkbox,
  Overlay,
  SearchInput,
  Select,
  Textarea,
  TextInput,
  SelectButton,
  TabBar,
  TabCountBadge,
  type ControlSize,
} from "@nexora/ui";
import { Search, X } from "lucide-react";
import { CustomerFilters } from "../../features/customers/CustomerFilters.tsx";
import { createRoot } from "react-dom/client";
import { CustomerPagination } from "../../features/customers/CustomerPagination.tsx";
import { RetailPagination } from "../../features/retail-packages/RetailPagination.tsx";
import { CarrierConnectionPagination } from "../../features/carrier-connections/CarrierConnectionList.tsx";
import { SyncHistoryPanel } from "../../features/carrier-connections/CarrierSyncPanels.tsx";
import {
  RetailFilterPopover,
  type FilterEditorIntent,
} from "../../features/retail-packages/RetailFilterPopover.tsx";
import { CarrierFilterPopover } from "../../features/carrier-connections/CarrierFilterPopover.tsx";
import { SYNC_FIXTURE, PARITY_PROVIDERS } from "./carrier-connections.ts";
import {
  filterLimitsError,
  type FilterCondition,
} from "../../features/retail-packages/filters.ts";
import type { CarrierFilterCondition } from "../../features/carrier-connections/types.ts";
import "../../styles/globals.css";
const params = new URLSearchParams(location.search);
const unknown = params.has("unknown"),
  empty = params.has("empty");
const overflowItems = [
  { id: "all", title: "Tất cả" },
  { id: "active", title: "Đang hoạt động" },
  { id: "disabled", title: "Không khả dụng", disabled: true },
  { id: "inactive", title: "Ngừng hoạt động" },
] as const;
function TabOverflowFixture() {
  const [count, setCount] = useState<number>();
  const [selection, setSelection] = useState("all");
  const [changes, setChanges] = useState(0);
  const [mounted, setMounted] = useState(true);
  return (
    <main>
      <input aria-label="Outside tab focus" />
      {[undefined, 0, 999, 100000, 1000000000, 1].map((n) => (
        <button
          key={String(n)}
          data-count-mode={String(n)}
          onClick={() => setCount(n)}
        >
          {String(n)}
        </button>
      ))}
      <button data-toggle-tabs onClick={() => setMounted((v) => !v)}>
        Mount/unmount
      </button>
      <output data-tab-overflow-state>
        {JSON.stringify({ selection, changes, mounted })}
      </output>
      <section data-tab-overflow-host style={{ width: 1000, maxWidth: "100%" }}>
        {mounted && (
          <TabBar
            items={overflowItems}
            value={selection}
            onValueChange={(v) => {
              setSelection(v);
              setChanges((n) => n + 1);
            }}
            idPrefix="overflow-tab"
            panelId="overflow-panel"
            ariaLabel="Dynamic counts"
            renderTrailing={(_, { active }) => (
              <TabCountBadge
                value={count}
                active={active}
                reserveDigits={params.has("carrierBadge") ? undefined : 3}
              />
            )}
          />
        )}
      </section>
      <div id="overflow-panel" />
    </main>
  );
}
function Fixture() {
  const [customer, setCustomer] = useState({
    page: empty || params.has("single") ? 1 : 2,
    pageSize: 10,
  });
  const [retail, setRetail] = useState({
    page: empty || params.has("single") ? 1 : 2,
    pageSize: 10,
  });
  const [carrier, setCarrier] = useState({
    page: empty || params.has("single") ? 1 : 2,
    pageSize: 10,
  });
  const [history, setHistory] = useState({
    page: 2,
    type: "all",
    state: "all",
    range: "",
    appliedRange: "",
  });
  const [retailIntent, setRetailIntent] = useState<FilterEditorIntent | null>(
    null,
  );
  const [confirmRetailFilter, setConfirmRetailFilter] = useState(false);
  const [filters, setFilters] = useState<FilterCondition[]>(
    params.has("max")
      ? Array.from({ length: 24 }, (_, i) => ({
          field: "trackingCode",
          operator: "contains",
          value: String(i),
        }))
      : [],
  );
  const [conditions, setConditions] = useState<CarrierFilterCondition[]>(
    params.has("carrierMax")
      ? Array.from(
          { length: 12 },
          (_, i): CarrierFilterCondition => ({
            id: `seed-${i}`,
            field: "accountName",
            operator: "contains",
            value: String(i),
          }),
        )
      : [],
  );
  const total = empty ? 0 : params.has("single") ? 3 : 73;
  const listTotal = Number(params.get("listTotal") ?? total);
  const historyTotal = Number(params.get("historyTotal") ?? 24);
  const data = {
    ...SYNC_FIXTURE,
    history: [],
    serverHistory: {
      total: historyTotal,
      types: [],
      summary: {
        total: historyTotal,
        completed: historyTotal,
        running: 0,
        failed: 0,
      },
    },
  };
  return (
    <main>
      <output hidden data-pager-fixture-state>
        {JSON.stringify({ customer, retail })}
      </output>
      {params.has("controls") && (
        <SelectButton
          mode="single"
          layout="segmented"
          ariaLabel="Standard segmented fixture"
          options={[
            { value: "first", label: "First" },
            { value: "second", label: "Second" },
          ]}
          value="first"
          onValueChange={() => {}}
        />
      )}
      <section data-pager-filter-case="customer">
        <h2>Customer</h2>
        <CustomerPagination
          query={customer}
          pagination={
            unknown
              ? undefined
              : {
                  ...customer,
                  total: listTotal,
                  totalPages: Math.ceil(listTotal / customer.pageSize),
                }
          }
          rowCount={unknown ? 0 : 10}
          stats={
            unknown
              ? { total: listTotal, active: listTotal, inactive: 0 }
              : undefined
          }
          loading={false}
          onQuery={(q) => setCustomer((v) => ({ ...v, ...q }))}
        />
      </section>
      <section data-pager-filter-case="retail">
        <h2>Retail</h2>
        <RetailPagination
          {...retail}
          total={listTotal}
          unavailable={unknown}
          onPage={(page) => setRetail((v) => ({ ...v, page }))}
          onSize={(pageSize) => setRetail({ page: 1, pageSize })}
        />
      </section>
      <section data-pager-filter-case="carrier">
        <h2>Carrier account</h2>
        <CarrierConnectionPagination
          model={{
            ...carrier,
            total,
            totalPages: Math.max(1, Math.ceil(total / carrier.pageSize)),
            rows: [],
            start: 11,
            end: 20,
          }}
          known={!unknown}
          onChange={(q) => setCarrier((v) => ({ ...v, ...q }))}
        />
      </section>
      <section data-pager-filter-case="history">
        <SyncHistoryPanel
          data={unknown ? undefined : data}
          query={history}
          onChange={(q) => setHistory((v) => ({ ...v, ...q }))}
          onInspect={() => {}}
        />
      </section>
      <section
        data-pager-filter-case="retail-filter"
        style={{ position: "relative", minHeight: 440 }}
      >
        <h2>Retail filter</h2>
        <button
          data-outside="retail-filter"
          style={{ position: "absolute", insetInlineEnd: 0, top: 0 }}
        >
          Outside retail
        </button>
        <RetailFilterPopover
          count={filters.length}
          intent={retailIntent}
          onIntent={setRetailIntent}
          validate={(filter) => filterLimitsError([...filters, filter])}
          onSubmit={(f) => {
            if (params.has("nested")) {
              setConfirmRetailFilter(true);
              return false;
            }
            setFilters((v) => [...v, f]);
            return true;
          }}
        />
        {confirmRetailFilter && (
          <Overlay
            open
            label="Xác nhận bộ lọc kiểm thử"
            onDismiss={() => setConfirmRetailFilter(false)}
          >
            <Button autoFocus onClick={() => setConfirmRetailFilter(false)}>
              Hủy xác nhận
            </Button>
          </Overlay>
        )}
        <output>{filters.length}</output>
      </section>
      <section
        data-pager-filter-case="carrier-filter"
        style={{ position: "relative", minHeight: 440 }}
      >
        <h2>Carrier filter</h2>
        <button data-outside="carrier-filter">Outside carrier</button>
        <CarrierFilterPopover
          conditions={conditions}
          providers={PARITY_PROVIDERS}
          allowEnvironment={params.has("environment")}
          onAdd={(f) => {
            if (conditions.length >= 12) return false;
            setConditions((v) => [...v, f]);
            return true;
          }}
        />
        <output>{conditions.length}</output>
      </section>
    </main>
  );
}
function SearchDemo({
  id,
  size = "default",
  density = "standard",
  custom = true,
  disabled = false,
  readOnly = false,
}: {
  id: string;
  size?: ControlSize;
  density?: "standard" | "compact";
  custom?: boolean;
  disabled?: boolean;
  readOnly?: boolean;
}) {
  const [value, setValue] = useState("Initial search"),
    [events, setEvents] = useState(0),
    [refVerified, setRefVerified] = useState(false);
  const ref = useRef<HTMLInputElement>(null);
  return (
    <section
      data-search-demo={id}
      data-events={events}
      data-ref-verified={refVerified}
    >
      <label htmlFor={id}>{id}</label>
      <SearchInput
        id={id}
        name={id}
        aria-label={id}
        ref={ref}
        size={size}
        density={density}
        value={value}
        maxLength={200}
        disabled={disabled}
        readOnly={readOnly}
        leadingIcon={<Search />}
        onChange={(event) => {
          setRefVerified(ref.current === event.currentTarget);
          setEvents((n) => n + 1);
          setValue(event.target.value);
        }}
        {...(custom
          ? {
              clearAction: {
                label: `Clear ${id}`,
                icon: <X />,
                onClick: () => {
                  setValue("");
                  ref.current?.focus();
                },
              },
            }
          : {})}
      />
    </section>
  );
}
function SearchControlsFixture() {
  const [draft, setDraft] = useState("");
  return (
    <main
      data-search-contract
      style={{ maxWidth: 480, padding: "var(--space-4)" }}
    >
      {(["default", "medium", "large"] as const).flatMap((size) =>
        (["standard", "compact"] as const).map((density) => (
          <SearchDemo
            key={size + density}
            id={`search-${size}-${density}`}
            size={size}
            density={density}
          />
        )),
      )}
      <SearchDemo id="search-disabled" disabled />
      <SearchDemo id="search-readonly" readOnly />
      <SearchDemo id="search-native" custom={false} />
      <CustomerFilters
        query={{ page: 1, pageSize: 20 }}
        draft={draft}
        onSearch={setDraft}
        onClear={() => setDraft("")}
        onReload={() => {}}
        onClearFilters={() => {}}
      />
    </main>
  );
}
function ButtonControlsFixture() {
  const [submits, setSubmits] = useState(0);
  const [actions, setActions] = useState(0);
  const activate = () => setActions((count) => count + 1);
  return (
    <main>
      <form
        id="standard-controls"
        style={{ display: "flex", alignItems: "center", gap: 12 }}
        onSubmit={(event) => {
          event.preventDefault();
          setSubmits((count) => count + 1);
        }}
      >
        <a
          id="styled-link"
          href="#standard-controls"
          className={buttonClassName()}
          data-size="default"
        >
          Link
        </a>
        <Button id="standard-default" icon type="submit" aria-label="Save">
          <Search aria-hidden="true" />
        </Button>
        <Button id="standard-medium" size="medium" icon aria-label="Inspect">
          <Search aria-hidden="true" />
        </Button>
        <Button id="standard-large" size="large" icon aria-label="Find">
          <Search aria-hidden="true" />
        </Button>
        <TextInput
          id="button-form-input"
          aria-label="Text input"
          defaultValue="Initial"
        />
        <Button id="standard-reset" presentation="standard" type="reset">
          Reset
        </Button>
        <Select aria-label="Select">
          <option>Choice</option>
        </Select>
        <Textarea aria-label="Textarea" />
        <Checkbox aria-label="Checkbox" />
        <output id="submits">{submits}</output>
      </form>
      {!params.has("standardOnly") && (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            setSubmits((count) => count + 1);
          }}
          style={{
            display: "flex",
            alignItems: "center",
            gap: 12,
            marginTop: 24,
          }}
        >
          <Button id="inline-action" presentation="inline" onClick={activate}>
            <Search aria-hidden="true" /> Assign
          </Button>
          <Button
            id="compact-small"
            presentation="compact"
            compactSize="small"
            aria-label="Copy"
            onClick={activate}
          >
            <Search aria-hidden="true" />
          </Button>
          <Button
            id="compact-default"
            presentation="compact"
            compactSize="default"
            tone="muted"
            aria-labelledby="compact-edit-label"
            onClick={activate}
          >
            <Search aria-hidden="true" />
          </Button>
          <Button
            id="compact-touch"
            presentation="compact"
            compactSize="touch"
            tone="success"
            aria-label="Open actions"
            ref={(button) => {
              if (button)
                button.dataset.nativeRef = String(
                  button instanceof HTMLButtonElement,
                );
            }}
            onClick={activate}
          >
            <Search aria-hidden="true" />
          </Button>
          <Button
            id="compact-disabled"
            presentation="compact"
            compactSize="default"
            aria-label="Unavailable"
            disabled
            onClick={activate}
          >
            <X aria-hidden="true" />
          </Button>
          <Button
            id="standard-disabled"
            type="submit"
            disabled
            onClick={activate}
          >
            Unavailable standard
          </Button>
          <Button
            id="inline-disabled"
            presentation="inline"
            disabled
            onClick={activate}
          >
            Unavailable inline
          </Button>
          <input
            id="after-disabled-actions"
            aria-label="After disabled actions"
          />
          <span id="compact-edit-label" hidden>
            Edit
          </span>
          <output id="actions">{actions}</output>
        </form>
      )}
    </main>
  );
}
createRoot(document.getElementById("fixture-root")!).render(
  params.has("buttonControls") ? (
    <ButtonControlsFixture />
  ) : params.has("tabOverflow") ? (
    <StrictMode>
      <TabOverflowFixture />
    </StrictMode>
  ) : params.has("searchControls") ? (
    <SearchControlsFixture />
  ) : (
    <Fixture />
  ),
);
