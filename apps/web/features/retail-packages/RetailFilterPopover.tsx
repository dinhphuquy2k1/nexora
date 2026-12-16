"use client";
import { useId, useLayoutEffect, useState, type ReactNode } from "react";
import {
  Button,
  Checkbox,
  SearchableCombobox,
  Select,
  TextInput,
  Textarea,
} from "@nexora/ui";
import {
  CalendarDays,
  Check,
  Filter,
  Link2,
  Link2Off,
  Package,
  Scale,
  Users,
} from "lucide-react";
import {
  LogisticsStage,
  ShipmentSearchLimits,
  ShipmentSearchPresets,
} from "@nexora/shared/shipment";
import { FilterPopoverShell } from "../../components/filter-popover/FilterPopoverShell.tsx";
import { FilterCustomerOptions } from "./FilterCustomerOptions.tsx";
import {
  createCondition,
  displayDate,
  filterFields,
  filterGroups,
  filterSummary,
  formatPresetRange,
  getOperators,
  isDateField,
  isPresence,
  isSet,
  operatorLabel,
  presetLabels,
  preserveTrackingBatch,
  stageLabels,
  trackingBatch,
  wireDate,
  type FilterCondition,
  type FilterField,
  type FilterGroup,
  type FilterOperator,
} from "./filters.ts";
import styles from "./retail-filters.module.css";

export type FilterEditorIntent = {
  condition?: FilterCondition;
  index?: number;
  trigger?: HTMLElement;
};
const fieldIcons = {
  package: Package,
  customer: Users,
  time: CalendarDays,
  cost: Scale,
} satisfies Record<FilterGroup, typeof Package>;
const fieldOptions = Object.keys(filterFields).filter(
  (key): key is FilterField => Object.hasOwn(filterFields, key),
);

function defaultOperator(field: FilterField): FilterOperator {
  if (isDateField(field)) return "preset";
  if (field === "weightKg") return "gte";
  if (field === "freightUnitPrice") return "between";
  return getOperators(field)[0];
}
function draftValue(
  condition: FilterCondition | undefined,
  field: FilterField,
  operator: FilterOperator,
) {
  const raw = condition && "value" in condition ? condition.value : undefined;
  let first = isDateField(field) && operator === "preset" ? "last7Days" : "";
  if (field === "hasCustomer") first = "false";
  let last = "";
  let selected: string[] = [];
  let currency = "VND";
  if (typeof raw === "string")
    first =
      isDateField(field) && operator !== "preset" ? displayDate(raw) : raw;
  else if (typeof raw === "boolean") first = String(raw);
  else if (Array.isArray(raw)) {
    if (field === "trackingCode") first = raw.join("\n");
    else if (isSet(operator)) selected = raw;
    else {
      first = isDateField(field) ? displayDate(raw[0] ?? "") : (raw[0] ?? "");
      last = isDateField(field) ? displayDate(raw[1] ?? "") : (raw[1] ?? "");
    }
  } else if (raw) {
    currency = raw.currency;
    first = "amount" in raw ? raw.amount : raw.min;
    last = "max" in raw ? raw.max : "";
  }
  return { first, last, selected, currency };
}

export function RetailFilterPopover({
  intent,
  onIntent,
  count,
  onSubmit,
  validate,
}: {
  intent: FilterEditorIntent | null;
  onIntent: (intent: FilterEditorIntent | null) => void;
  count: number;
  onSubmit: (condition: FilterCondition, intent: FilterEditorIntent) => boolean;
  validate: (
    condition: FilterCondition,
    intent: FilterEditorIntent,
  ) => string | undefined;
}) {
  const [size, setSize] = useState<{
    intent: FilterEditorIntent;
    width: number;
  }>();
  return (
    <FilterPopoverShell
      trigger={
        <>
          <Filter size={15} aria-hidden="true" /> Bộ lọc{" "}
          {count > 0 && <span className={styles.triggerCount}>{count}</span>}
        </>
      }
      triggerLabel="Bộ lọc"
      dialogLabel={
        intent?.condition ? "Sửa điều kiện lọc" : "Thêm điều kiện lọc"
      }
      title={intent?.condition ? "Sửa điều kiện lọc" : "Thêm điều kiện lọc"}
      open={intent !== null}
      onOpenChange={(open) => onIntent(open ? {} : null)}
      activeTrigger
      anchorClassName={styles.filterAnchor}
      panelClassName={styles.panel}
      headingClassName={styles.heading}
      initialFocusSelector="[data-editor-operator], [type=radio]:checked"
      floatingWidth={size?.intent === intent ? size.width : 440}
      returnFocusTo={intent?.trigger}
    >
      {({ close }) =>
        intent && (
          <ConditionEditor
            key={`${intent.index ?? "new"}-${intent.condition?.field ?? "tracking"}`}
            intent={intent}
            validate={validate}
            onSubmit={(condition) => {
              if (onSubmit(condition, intent)) close();
            }}
            close={close}
            onWidth={(width) =>
              setSize((current) =>
                current?.intent === intent && current.width === width
                  ? current
                  : { intent, width },
              )
            }
          />
        )
      }
    </FilterPopoverShell>
  );
}

function ConditionEditor({
  intent,
  onSubmit,
  close,
  validate,
  onWidth,
}: {
  intent: FilterEditorIntent;
  onSubmit: (condition: FilterCondition) => void;
  close: () => void;
  validate: (
    condition: FilterCondition,
    intent: FilterEditorIntent,
  ) => string | undefined;
  onWidth: (width: number) => void;
}) {
  const id = useId();
  const [field, setField] = useState<FilterField>(
    intent.condition?.field ?? "trackingCode",
  );
  const [operator, setOperator] = useState<FilterOperator>(
    intent.condition?.operator ?? defaultOperator(field),
  );
  const [draft, setDraft] = useState(() =>
    draftValue(intent.condition, field, operator),
  );
  const [touched, setTouched] = useState(false);
  const [fieldOpen, setFieldOpen] = useState(false);
  const [fieldSearch, setFieldSearch] = useState("");
  const [portal, setPortal] = useState<HTMLDivElement | null>(null);
  const [replaceBatch, setReplaceBatch] = useState(false);
  const preservedBatch =
    !replaceBatch && field === "trackingCode"
      ? preserveTrackingBatch(intent.condition, operator)
      : null;
  const condition =
    preservedBatch ??
    createCondition(
      field,
      operator,
      draft.first,
      draft.last,
      draft.selected,
      draft.currency,
    );
  const weightError =
    operator === "between"
      ? "Nhập hai mức cân nặng hợp lệ và giá trị bắt đầu không lớn hơn giá trị kết thúc."
      : "Nhập cân nặng không âm với tối đa 3 chữ số thập phân.";
  const error = condition
    ? validate(condition, intent)
    : touched
      ? field === "weightKg"
        ? weightError
        : "Kiểm tra lại giá trị và giới hạn của điều kiện lọc."
      : undefined;
  const present = isPresence(operator);
  const wide =
    field === "customerId"
      ? 500
      : (isDateField(field) &&
            (operator === "preset" || operator === "between")) ||
          (field === "trackingCode" && isSet(operator))
        ? 480
        : !present &&
            (field === "freightUnitPrice" ||
              (field === "weightKg" && operator === "between"))
          ? 464
          : 440;
  useLayoutEffect(() => {
    onWidth(wide);
  }, [onWidth, wide]);
  const items = fieldOptions.filter(
    (option) =>
      (option === field && !fieldSearch) ||
      `${filterFields[option].label} ${filterGroups[filterFields[option].group]}`
        .toLocaleLowerCase("vi")
        .includes(fieldSearch.trim().toLocaleLowerCase("vi")),
  );
  function update(patch: Partial<typeof draft>) {
    setDraft((previous) => ({ ...previous, ...patch }));
  }
  function changeOperator(next: FilterOperator) {
    const previous = operator;
    setOperator(next);
    if (
      isPresence(next) ||
      isPresence(previous) ||
      (isDateField(field) && (previous === "preset" || next === "preset"))
    )
      setDraft(draftValue(undefined, field, next));
    if (field === "trackingCode" && isSet(previous) && !isSet(next))
      update({ first: "" });
    setTouched(false);
  }
  function selectField(next: FilterField | null) {
    if (next && next !== field) {
      setReplaceBatch(true);
      setField(next);
      const nextOperator = defaultOperator(next);
      setOperator(nextOperator);
      setDraft(draftValue(undefined, next, nextOperator));
      setTouched(false);
    }
  }
  const selectedIcon = fieldIcons[filterFields[field].group];
  const SelectedIcon = selectedIcon;
  const limit = ShipmentSearchLimits.textLength;
  const inputProps = {
    "aria-invalid": Boolean(error),
    "aria-describedby": error ? `${id}-error` : undefined,
    onBlur: () => {
      if (draft.first || draft.last) setTouched(true);
    },
  };
  const textInput = (
    label: string,
    placeholder: string,
    key: "first" | "last",
    suffix?: ReactNode,
    numeric = false,
    price = false,
  ) => (
    <div
      className={
        price ? `${styles.valueInput} ${styles.priceInput}` : styles.valueInput
      }
    >
      <TextInput
        {...inputProps}
        aria-label={label}
        placeholder={placeholder}
        value={draft[key]}
        inputMode={numeric ? "decimal" : undefined}
        onChange={(event) => update({ [key]: event.target.value })}
      />
      {suffix && <span className={styles.suffix}>{suffix}</span>}
    </div>
  );
  function dateInput(label: string, key: "first" | "last") {
    return (
      <div className={styles.dateInput}>
        {textInput(label, "dd/mm/yyyy", key, " ")}
        <div className={styles.calendarControl}>
          <CalendarDays size={14} aria-hidden="true" />
          <TextInput
            type="date"
            aria-label={`Lịch cho ${label.toLocaleLowerCase("vi")}`}
            value={wireDate(draft[key]) ?? ""}
            onChange={(event) => {
              update({ [key]: displayDate(event.target.value) });
              setTouched(true);
            }}
          />
        </div>
      </div>
    );
  }
  function editor() {
    if (present) return null;
    if (field === "customerId")
      return (
        <FilterCustomerOptions
          selected={draft.selected}
          onChange={(selected) => update({ selected })}
        />
      );
    if (field === "logisticsStage")
      return (
        <div className={styles.optionList}>
          {Object.values(LogisticsStage).map((stage) => (
            <Checkbox
              key={stage}
              appearance="accent"
              checked={draft.selected.includes(stage)}
              onChange={(event) =>
                update({
                  selected: event.target.checked
                    ? [...draft.selected, stage]
                    : draft.selected.filter((other) => other !== stage),
                })
              }
            >
              {stageLabels[stage]}
            </Checkbox>
          ))}
        </div>
      );
    if (field === "hasCustomer")
      return (
        <div
          className={styles.choiceGrid}
          role="radiogroup"
          aria-label="Trạng thái liên kết khách hàng"
        >
          {[
            {
              value: "false",
              label: "Chưa liên kết",
              icon: Link2Off,
              description: "Kiện hàng chưa được gắn khách hàng.",
            },
            {
              value: "true",
              label: "Đã liên kết",
              icon: Link2,
              description: "Kiện hàng đã được gắn khách hàng.",
            },
          ].map(({ value, label, icon: Icon, description }) => (
            <label className={styles.radioChoice} key={value}>
              <input
                name={`${id}-linkage`}
                type="radio"
                aria-label={label}
                checked={value === draft.first}
                onChange={() => update({ first: value })}
              />
              <span>
                <strong className={styles.iconLabel}>
                  <Icon size={14} aria-hidden="true" />
                  {label}
                </strong>
                <small>{description}</small>
              </span>
            </label>
          ))}
        </div>
      );
    if (isDateField(field)) {
      if (operator === "preset") {
        const preset = ShipmentSearchPresets.find(
          (candidate) => candidate === draft.first,
        );
        return (
          <>
            <div className={styles.choiceGrid} aria-label="Khoảng ngày nhanh">
              {ShipmentSearchPresets.map((value) => (
                <Button
                  key={value}
                  variant="secondary"
                  aria-pressed={value === preset}
                  className={styles.preset}
                  onClick={() => update({ first: value })}
                >
                  {presetLabels[value]}
                  {value === preset && <Check aria-hidden="true" size={14} />}
                </Button>
              ))}
            </div>
            {preset && (
              <div>
                <strong>
                  {presetLabels[preset]} · {formatPresetRange(preset)}
                </strong>
                <p className={styles.hint}>
                  Tự cập nhật theo ngày tìm kiếm, giờ Việt Nam.
                </p>
              </div>
            )}
          </>
        );
      }
      const start = dateInput(
        operator === "between" ? "Từ ngày" : "Ngày",
        "first",
      );
      return operator === "between" ? (
        <div className={styles.choiceGrid}>
          <div className={styles.field}>
            <span className={styles.fieldLabel}>Từ ngày</span>
            {start}
          </div>
          <div className={styles.field}>
            <span className={styles.fieldLabel}>Đến ngày</span>
            {dateInput("Đến ngày", "last")}
          </div>
        </div>
      ) : (
        start
      );
    }
    if (field === "weightKg" || field === "freightUnitPrice") {
      const price = field === "freightUnitPrice";
      const suffix = price ? `${draft.currency || "VND"}/kg` : "kg";
      const amount = textInput(
        operator === "between" ? "Giá trị từ" : "Giá trị",
        price ? "Ví dụ: 12.50" : "Ví dụ: 10",
        "first",
        suffix,
        true,
        price,
      );
      const amounts =
        operator === "between" ? (
          <div className={styles.choiceGrid}>
            {amount}
            {textInput("Giá trị đến", "Đến", "last", suffix, true, price)}
          </div>
        ) : (
          amount
        );
      if (!price) return amounts;
      const currencyControl = (
        <label className={styles.currency}>
          <span className={styles.fieldLabel}>Tiền tệ</span>
          <TextInput
            aria-label="Tiền tệ ISO"
            list={`${id}-currencies`}
            value={draft.currency}
            placeholder="VND"
            maxLength={3}
            onChange={(event) =>
              update({ currency: event.target.value.toUpperCase() })
            }
          />
          <datalist id={`${id}-currencies`}>
            {["VND", "CNY", "USD"].map((code) => (
              <option key={code} value={code} />
            ))}
          </datalist>
        </label>
      );
      return (
        <>
          {operator === "between" ? (
            <>
              {currencyControl}
              {amounts}
            </>
          ) : (
            <div className={styles.priceRow}>
              {currencyControl}
              {amounts}
            </div>
          )}
        </>
      );
    }
    if (field === "trackingCode" && isSet(operator)) {
      if (preservedBatch)
        return (
          <>
            <Textarea
              readOnly
              aria-label="Danh sách mã vận đơn"
              value={JSON.stringify(preservedBatch.value)}
            />
            <p className={styles.hint}>
              Danh sách đã lưu có mã chứa ký tự phân cách. Bạn có thể giữ nguyên
              hoặc nhập danh sách mới.
            </p>
            <Button
              variant="secondary"
              onClick={() => {
                setReplaceBatch(true);
                update({ first: "" });
                setTouched(false);
              }}
            >
              Thay danh sách mã vận đơn
            </Button>
          </>
        );
      const { raw, values } = trackingBatch(draft.first);
      return (
        <>
          <Textarea
            {...inputProps}
            aria-label="Danh sách mã vận đơn"
            placeholder={"Ví dụ: UNI001\nUNI002"}
            value={draft.first}
            onChange={(event) => update({ first: event.target.value })}
          />
          <div className={styles.between}>
            <span className={styles.hint}>
              Dán mã từ Excel, phân cách bằng xuống dòng hoặc dấu phẩy.
            </span>
            <strong>
              {values.length}/{ShipmentSearchLimits.setValues}
            </strong>
          </div>
          {raw.length !== values.length && (
            <span className={styles.hint}>{raw.length} mã đã nhập</span>
          )}
        </>
      );
    }
    return (
      <>
        {textInput(
          filterFields[field].label,
          field === "trackingCode" ? "Nhập mã vận đơn…" : "Nhập tên sản phẩm…",
          "first",
        )}
        <div className={styles.between}>
          <span className={styles.hint}>
            {field === "trackingCode"
              ? "Ký tự đặc biệt được tìm theo nghĩa gốc."
              : "Tìm tên sản phẩm có dấu hoặc không dấu."}
          </span>
          <span className={styles.hint}>
            {draft.first.length}/{limit}
          </span>
        </div>
      </>
    );
  }
  return (
    <>
      <form
        className={styles.editorForm}
        onSubmit={(event) => {
          event.preventDefault();
          if (condition && !error) onSubmit(condition);
          else setTouched(true);
        }}
      >
        <div className={styles.editorBody}>
          <div
            className={
              field === "customerId"
                ? styles.customerControls
                : styles.editorControls
            }
          >
            <div className={styles.field}>
              <SearchableCombobox
                className={styles.fieldSelector}
                label="Trường lọc"
                id={`${id}-field`}
                value={field}
                items={items}
                searchValue={fieldSearch}
                onSearchChange={setFieldSearch}
                open={fieldOpen}
                onOpenChange={(open) => {
                  setFieldOpen(open);
                  if (!open) setFieldSearch("");
                }}
                onChange={selectField}
                status={{ kind: "ready" }}
                datasetKey={fieldSearch}
                clearable={false}
                portalContainer={portal}
                getItemKey={(item) => item}
                getItemLabel={(item) => filterFields[item].label}
                renderSelected={(item) => (
                  <span className={styles.iconLabel}>
                    <SelectedIcon size={14} />
                    {filterFields[item].label}
                  </span>
                )}
                renderItem={(item) => {
                  const group = filterFields[item].group;
                  const Icon = fieldIcons[group];
                  const previous = items[items.indexOf(item) - 1];
                  return (
                    <span className={styles.fieldOption}>
                      {(!previous ||
                        filterFields[previous].group !== group) && (
                        <small>{filterGroups[group]}</small>
                      )}
                      <span className={styles.iconLabel}>
                        <Icon size={14} />
                        {filterFields[item].label}
                      </span>
                    </span>
                  );
                }}
              />
            </div>
            {field !== "hasCustomer" && (
              <div className={styles.field}>
                <label htmlFor={`${id}-operator`}>Điều kiện</label>
                <Select
                  id={`${id}-operator`}
                  data-editor-operator
                  value={operator}
                  onChange={(event) => {
                    const next = getOperators(field).find(
                      (value) => value === event.target.value,
                    );
                    if (next) changeOperator(next);
                  }}
                >
                  {getOperators(field).map((value) => (
                    <option key={value} value={value}>
                      {operatorLabel(field, value)}
                    </option>
                  ))}
                </Select>
              </div>
            )}
          </div>
          {!present && (
            <div className={styles.field}>
              <span className={styles.fieldLabel}>Giá trị</span>
              {editor()}
            </div>
          )}
          {error && (
            <p id={`${id}-error`} className={styles.error} role="alert">
              {error}
            </p>
          )}
          {condition &&
            !error &&
            !present &&
            field !== "hasCustomer" &&
            operator !== "preset" && (
              <p className={styles.hint}>{filterSummary(condition)}</p>
            )}
        </div>
        <footer className={styles.footer}>
          <Button variant="secondary" onClick={close}>
            Hủy
          </Button>
          <Button
            variant="navy"
            type="submit"
            disabled={!condition || Boolean(error)}
          >
            {intent.condition ? "Lưu thay đổi" : "Thêm điều kiện"}
          </Button>
        </footer>
      </form>
      <div ref={setPortal} />
    </>
  );
}
