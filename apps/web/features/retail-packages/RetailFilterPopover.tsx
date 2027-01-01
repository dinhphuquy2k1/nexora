"use client";
import {
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import {
  Button,
  Checkbox,
  Radio,
  SearchableCombobox,
  Select,
  TextInput,
  Textarea,
} from "@nexora/ui";
import {
  CircleAlert,
  CalendarDays,
  Check,
  Filter,
  Link2,
  Link2Off,
  Package,
  Scale,
  Users,
  X,
} from "lucide-react";
import {
  ShipmentSearchOperator as Op,
  LogisticsStage,
  ShipmentSearchLimits,
  ShipmentSearchPresets,
  ShipmentWeightUnit,
} from "@nexora/shared/shipment";
import { FilterPopoverShell } from "../../components/filter-popover/FilterPopoverShell.tsx";
import { type CustomerLabels } from "./filter-display.ts";
import {
  createEditorDraft,
  changeDraftOperator,
} from "./filter-editor-draft.ts";
import { matchingFields } from "./filter-field-search.ts";
import { FilterCustomerOptions } from "./FilterCustomerOptions.tsx";
import {
  validateDraft,
  validCurrency,
  decimalPolicy,
  type IssueTarget,
  type FilterIssue,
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
  trackingBatch,
  wireDate,
  type FilterCondition,
  type FilterField,
  type FilterGroup,
  type FilterOperator,
} from "./filters.ts";
import { stageLabel } from "./presentation.ts";
import styles from "./retail-filters.module.css";

export type FilterEditorIntent = {
  condition?: FilterCondition;
  index?: number;
  trigger?: HTMLElement;
};
const focusSelector = "[data-filter-focus]";
const fieldIcons = {
  package: Package,
  customer: Users,
  time: CalendarDays,
  cost: Scale,
} satisfies Record<FilterGroup, typeof Package>;
export function RetailFilterPopover({
  intent,
  labels = new Map(),
  triggerIconRef,
  onIntent,
  count,
  onSubmit,
  validate,
}: {
  labels?: CustomerLabels;
  triggerIconRef?: RefObject<SVGSVGElement | null>;
  intent: FilterEditorIntent | null;
  onIntent: (intent: FilterEditorIntent | null) => void;
  count: number;
  onSubmit: (
    condition: FilterCondition,
    intent: FilterEditorIntent,
    labels: CustomerLabels,
  ) => boolean;
  validate: (
    condition: FilterCondition,
    intent: FilterEditorIntent,
  ) => FilterIssue | undefined;
}) {
  const localIcon = useRef<SVGSVGElement>(null);
  const triggerIcon = triggerIconRef ?? localIcon;
  const submittedFrom = useRef<FilterEditorIntent | null>(null);
  useLayoutEffect(() => {
    // The shell restores focus before React removes a replaced chip.
    if (
      !intent &&
      submittedFrom.current &&
      document.activeElement === document.body
    ) {
      const chip = submittedFrom.current.trigger;
      (chip?.isConnected
        ? chip
        : triggerIcon.current?.closest("button")
      )?.focus();
    }
    submittedFrom.current = null;
  }, [intent, triggerIcon]);
  const [size, setSize] = useState<{
    intent: FilterEditorIntent;
    width: number;
  }>();
  return (
    <FilterPopoverShell
      trigger={
        <>
          <Filter ref={triggerIcon} size={15} aria-hidden="true" /> Bộ lọc{" "}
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
      initialFocusSelector={focusSelector}
      floatingWidth={size?.intent === intent ? size.width : 440}
      returnFocusTo={intent?.trigger}
    >
      {({ close }) =>
        intent && (
          <ConditionEditor
            key={`${intent.index ?? "new"}-${intent.condition?.field ?? "tracking"}`}
            intent={intent}
            labels={labels}
            validate={validate}
            onSubmit={(condition, known) => {
              submittedFrom.current = intent;
              if (onSubmit(condition, intent, known)) close();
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

function issueMessage(
  issue: FilterIssue,
  field: FilterField,
  operator: FilterOperator,
) {
  const { code, target, max, position } = issue;
  const date = isDateField(field);
  const label = date ? "Ngày" : filterFields[field].label;
  const value = label.toLocaleLowerCase("vi");
  switch (code) {
    case "field":
      return "Chọn trường lọc hợp lệ.";
    case "operator":
      return "Chọn điều kiện phù hợp với trường lọc.";
    case "required": {
      if (target === "currency") return "Nhập mã tiền tệ.";
      if (target === "selected") return "Chọn ít nhất một " + value + ".";
      if (operator === Op.BETWEEN)
        return (
          "Nhập " + value + (target === "last" ? " kết thúc." : " bắt đầu.")
        );
      return "Nhập " + value + ".";
    }
    case "invalidText":
      return (
        (position ? "Mã thứ " + position : label) +
        " không hợp lệ. Hãy kiểm tra ký tự đã nhập."
      );
    case "textLength":
      return (
        (position ? "Mã thứ " + position : label) +
        " vượt quá " +
        max +
        " ký tự."
      );
    case "negative":
      return label + " phải bằng hoặc lớn hơn 0.";
    case "precision":
      return (
        label + " chỉ hỗ trợ tối đa " + max + " chữ số trước dấu thập phân."
      );
    case "scale":
      return label + " chỉ hỗ trợ tối đa " + max + " chữ số thập phân.";
    case "decimal":
      return (
        "Nhập " + value + " bằng chữ số, dùng dấu chấm cho phần thập phân."
      );
    case "order":
      return date
        ? "Ngày kết thúc phải bằng hoặc sau ngày bắt đầu."
        : "Giá trị kết thúc phải bằng hoặc lớn hơn giá trị bắt đầu.";
    case "currency":
      return "Nhập mã tiền tệ gồm 3 chữ cái từ A đến Z.";
    case "date":
      return "Nhập ngày hợp lệ theo dạng DD/MM/YYYY.";
    case "preset":
      return "Chọn khoảng ngày nhanh hợp lệ.";
    case "boolean":
      return "Chọn trạng thái liên kết.";
    case "uuid":
      return "Chọn lại khách hàng có mã định danh hợp lệ.";
    case "stage":
      return "Chọn trạng thái vận chuyển hợp lệ.";
    case "setLimit":
      return "Chọn tối đa " + max + " giá trị khác nhau.";
    case "pasteLimit":
      return "Mỗi lần nhập tối đa " + max + " mã vận đơn, kể cả mã trùng.";
    case "conditionLimit":
      return "Tối đa " + max + " điều kiện lọc.";
    case "operandLimit":
      return "Tối đa " + max + " giá trị cho tất cả điều kiện.";
    case "duplicate":
      return "Điều kiện này đã được áp dụng.";
    case "stale":
      return "Điều kiện đang sửa đã thay đổi. Hãy mở lại trình sửa.";
    case "linkage":
      return "Hãy bỏ trạng thái Chưa liên kết trước khi áp dụng điều kiện này.";
    case "budget":
      return "Bộ lọc vượt quá giới hạn dữ liệu tìm kiếm. Hãy bớt điều kiện hoặc giá trị và thử lại.";
  }
}

function ConditionEditor({
  intent,
  labels,
  onSubmit,
  close,
  validate,
  onWidth,
}: {
  intent: FilterEditorIntent;
  labels: CustomerLabels;
  onSubmit: (condition: FilterCondition, known: CustomerLabels) => void;
  close: () => void;
  validate: (
    condition: FilterCondition,
    intent: FilterEditorIntent,
  ) => FilterIssue | undefined;
  onWidth: (width: number) => void;
}) {
  const id = useId();
  const composing = useRef(false);
  const [{ field, operator, draft }, setEditorDraft] = useState(() =>
    createEditorDraft(intent.condition),
  );
  const [known, setKnown] = useState(labels);
  const fieldSelector = useRef<HTMLDivElement>(null);
  const editedTracking = useRef(false);
  const [touched, setTouched] = useState<IssueTarget[]>([]);
  const [submitted, setSubmitted] = useState(false);
  function clearFeedback() {
    setTouched([]);
    setSubmitted(false);
  }
  const [fieldOpen, setFieldOpen] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const previousField = useRef(field);
  useLayoutEffect(() => {
    if (fieldOpen || previousField.current === field) return;
    previousField.current = field;
    // A selection may unmount the old value without focusing the combobox.
    if (document.activeElement === document.body)
      form.current?.querySelector<HTMLElement>(focusSelector)?.focus();
  }, [field, fieldOpen]);
  const [fieldSearch, setFieldSearch] = useState("");
  const [portal, setPortal] = useState<HTMLDivElement | null>(null);
  const [replaceBatch, setReplaceBatch] = useState(false);
  const preservedBatch =
    !replaceBatch && field === "trackingCode"
      ? preserveTrackingBatch(intent.condition, operator)
      : null;
  const result = preservedBatch
    ? { ok: true as const, condition: preservedBatch }
    : validateDraft(
        field,
        operator,
        draft.first,
        draft.last,
        draft.selected,
        draft.currency,
      );
  const condition = result.ok ? result.condition : undefined;
  const issue = result.ok
    ? validate(result.condition, intent)
    : (touched
        .map((target) => result.issues.find((item) => item.target === target))
        .find(Boolean) ??
      result.issues.find((item) => item.max !== undefined) ??
      (submitted ? result.issues[0] : undefined));
  const error = issue ? issueMessage(issue, field, operator) : undefined;
  const numericField = field === "weightKg" || field === "freightUnitPrice";
  const present = isPresence(operator);
  const wide =
    field === "customerId"
      ? 500
      : (isDateField(field) &&
            (operator === Op.PRESET || operator === Op.BETWEEN)) ||
          (field === "trackingCode" && isSet(operator))
        ? 480
        : !present &&
            (field === "freightUnitPrice" ||
              (field === "weightKg" && operator === Op.BETWEEN))
          ? 464
          : 440;
  useLayoutEffect(() => {
    onWidth(wide);
  }, [onWidth, wide]);
  const items = matchingFields(fieldSearch);
  function update(patch: Partial<typeof draft>) {
    setEditorDraft((previous) => ({
      ...previous,
      draft: { ...previous.draft, ...patch },
    }));
  }
  function changeOperator(next: FilterOperator) {
    setEditorDraft((previous) => changeDraftOperator(previous, next));
    clearFeedback();
  }
  function selectField(next: FilterField | null) {
    if (next && next !== field) {
      editedTracking.current = false;
      setReplaceBatch(true);
      setKnown(labels);
      setEditorDraft(createEditorDraft(next));
      clearFeedback();
    }
  }
  const selectedIcon = fieldIcons[filterFields[field].group];
  const SelectedIcon = selectedIcon;
  const limit = ShipmentSearchLimits.textLength;
  function description(target: IssueTarget) {
    const invalid = Boolean(error && issue?.target === target);
    return {
      "aria-invalid": invalid,
      "aria-describedby": invalid ? `${id}-error` : undefined,
    };
  }
  function leave(target: IssueTarget) {
    return (event: React.FocusEvent<HTMLElement>) => {
      // Moving straight from initial focus to the field picker is navigation.
      if (
        target === "first" &&
        field === "trackingCode" &&
        !draft.first &&
        !editedTracking.current &&
        fieldSelector.current?.contains(event.relatedTarget)
      )
        return;
      if (!event.currentTarget.contains(event.relatedTarget))
        setTouched((previous) => [
          target,
          ...previous.filter((item) => item !== target),
        ]);
    };
  }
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
        id={`${id}-${key}`}
        data-filter-focus={key === "first" || undefined}
        {...description(key)}
        onBlur={isDateField(field) ? undefined : leave(key)}
        aria-label={label}
        placeholder={placeholder}
        value={draft[key]}
        inputMode={numeric ? "decimal" : undefined}
        onChange={(event) => {
          if (field === "trackingCode") editedTracking.current = true;
          update({ [key]: event.target.value });
        }}
      />
      {suffix && <span className={styles.suffix}>{suffix}</span>}
    </div>
  );
  function dateInput(label: string, key: "first" | "last") {
    return (
      <div className={styles.dateInput} onBlur={leave(key)}>
        {textInput(label, "dd/mm/yyyy", key, " ")}
        {draft[key] && (
          <Button
            type="button"
            presentation="compact"
            className={styles.clearDate}
            aria-label={`Xóa ${label.toLocaleLowerCase("vi")}`}
            onClick={(event) => {
              event.currentTarget.parentElement
                ?.querySelector("input")
                ?.focus();
              setTouched((previous) =>
                previous.filter((target) => target !== key),
              );
              setSubmitted(false);
              update({ [key]: "" });
            }}
          >
            <X size={14} aria-hidden="true" />
          </Button>
        )}
        <div className={styles.calendarControl}>
          <CalendarDays size={14} aria-hidden="true" />
          <TextInput
            type="date"
            {...description(key)}
            aria-label={`Lịch cho ${label.toLocaleLowerCase("vi")}`}
            value={wireDate(draft[key]) ?? ""}
            onChange={(event) => {
              update({ [key]: displayDate(event.target.value) });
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
          excluding={operator === Op.NOT_IN}
          known={known}
          setKnown={setKnown}
          selected={draft.selected}
          onChange={(selected) => update({ selected })}
        />
      );
    if (field === "logisticsStage")
      return (
        <div className={styles.optionList}>
          {Object.values(LogisticsStage).map((stage, index) => (
            <Checkbox
              key={stage}
              data-filter-focus={index === 0 || undefined}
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
              {stageLabel(stage)}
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
            <Radio
              key={value}
              className={styles.radioChoice}
              name={`${id}-linkage`}
              value={value}
              data-filter-focus={value === draft.first || undefined}
              aria-label={label}
              checked={value === draft.first}
              onChange={() => update({ first: value })}
            >
              <strong className={styles.iconLabel}>
                <Icon size={14} aria-hidden="true" />
                {label}
              </strong>
              <small>{description}</small>
            </Radio>
          ))}
        </div>
      );
    if (isDateField(field)) {
      if (operator === Op.PRESET) {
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
                  data-filter-focus={value === preset || undefined}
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
                  {presetLabels[preset]} ·{" "}
                  {formatPresetRange(preset, new Date())}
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
        operator === Op.BETWEEN ? "Từ ngày" : "Ngày",
        "first",
      );
      return operator === Op.BETWEEN ? (
        <div className={styles.choiceGrid}>
          <div className={styles.field}>
            <span className={styles.fieldLabel}>Từ ngày</span>
            {start}
          </div>
          <div className={styles.field}>
            <span className={styles.fieldLabel}>Đến hết ngày</span>
            {dateInput("Đến hết ngày", "last")}
          </div>
        </div>
      ) : (
        start
      );
    }
    if (field === "weightKg" || field === "freightUnitPrice") {
      const price = field === "freightUnitPrice";
      const currency = validCurrency(draft.currency) ? draft.currency : "";
      const priceSuffix = currency
        ? currency + "/" + ShipmentWeightUnit.KILOGRAM
        : undefined;
      const suffix = price ? priceSuffix : ShipmentWeightUnit.KILOGRAM;
      const rangePreview =
        condition?.field === "freightUnitPrice" &&
        condition.operator === Op.BETWEEN
          ? `${condition.value.min} – ${condition.value.max}\u00a0${condition.value.currency}/${condition.value.unit}`
          : undefined;
      const feedback = (
        <div className={styles.amountFeedback}>
          {error && issue?.target !== "currency" ? (
            <p id={`${id}-error`} className={styles.error} role="alert">
              <CircleAlert size={14} aria-hidden="true" /> {error}
            </p>
          ) : condition ? (
            <strong>
              {field === "weightKg" && operator === Op.GTE
                ? `Cân nặng ≥ ${draft.first} ${ShipmentWeightUnit.KILOGRAM}`
                : (rangePreview ?? filterSummary(condition))}
            </strong>
          ) : (
            <p className={styles.hint}>
              Số ≥ 0, dùng dấu chấm, tối đa {decimalPolicy[field].scale} chữ số
              thập phân.
            </p>
          )}
        </div>
      );
      const amount = textInput(
        operator === Op.BETWEEN ? "Giá trị từ" : "Giá trị",
        price ? "Ví dụ: 12.50" : "Ví dụ: 10",
        "first",
        suffix,
        true,
        price,
      );
      const amounts =
        operator === Op.BETWEEN ? (
          <div className={styles.choiceGrid}>
            <div className={styles.field}>
              <label htmlFor={`${id}-first`}>Giá trị từ</label>
              {amount}
            </div>
            <div className={styles.field}>
              <label htmlFor={`${id}-last`}>Giá trị đến</label>
              {textInput("Giá trị đến", "Đến", "last", suffix, true, price)}
            </div>
          </div>
        ) : (
          amount
        );
      if (!price)
        return (
          <>
            {amounts}
            {feedback}
          </>
        );
      const currencyControl = (
        <label className={styles.currency}>
          <span className={styles.fieldLabel}>Tiền tệ</span>
          <TextInput
            aria-label="Tiền tệ ISO"
            {...description("currency")}
            onBlur={leave("currency")}
            value={draft.currency}
            placeholder="VND"
            onChange={(event) =>
              update({ currency: event.target.value.toUpperCase() })
            }
          />
        </label>
      );
      return (
        <>
          {operator === Op.BETWEEN ? (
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
          <div
            className={styles.currencyChoices}
            role="group"
            aria-label="Gợi ý tiền tệ"
          >
            {["VND", "CNY", "USD"].map((code) => (
              <Button
                key={code}
                variant="secondary"
                aria-label={`Chọn tiền tệ ${code}`}
                aria-pressed={draft.currency === code}
                onClick={() => update({ currency: code })}
              >
                {code}
              </Button>
            ))}
          </div>
          {feedback}
        </>
      );
    }
    if (field === "trackingCode" && isSet(operator)) {
      if (preservedBatch)
        return (
          <>
            <Textarea
              data-filter-focus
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
                clearFeedback();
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
            data-filter-focus
            {...description("first")}
            onBlur={leave("first")}
            aria-label="Danh sách mã vận đơn"
            placeholder={"Ví dụ: UNI001\nUNI002"}
            value={draft.first}
            onChange={(event) => update({ first: event.target.value })}
          />
          <p className={styles.hint}>
            Dán mã từ Excel, phân cách bằng xuống dòng, dấu phẩy hoặc Tab.
          </p>
          <p role="status" className={styles.hint}>
            Đã nhập {raw.length} · {values.length}/
            {ShipmentSearchLimits.setValues} mã khác nhau · Đã loại{" "}
            {raw.length - values.length} mã trùng
          </p>
        </>
      );
    }
    return (
      <>
        {textInput(
          filterFields[field].label,
          field === "trackingCode" ? "Ví dụ SF294810293" : "Nhập tên sản phẩm…",
          "first",
        )}
        <div className={styles.between}>
          <span className={styles.hint}>
            {field === "trackingCode"
              ? "%, _ và * được tìm như ký tự thường"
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
        ref={form}
        className={styles.editorForm}
        aria-describedby={issue?.target === "form" ? `${id}-error` : undefined}
        onKeyDownCapture={(event) => {
          if (event.key !== "Escape") return;
          if (event.nativeEvent.isComposing || composing.current) {
            event.stopPropagation();
            return;
          }
          // Let the open native picker handle Escape before the outer shell.
          if (
            event.target instanceof Element &&
            CSS.supports("selector(:open)") &&
            event.target.closest("select[data-editor-operator]:open")
          ) {
            event.stopPropagation();
            return;
          }
          // A closed Base UI combobox consumes Escape to clear its selection.
          // This field is required. Dismiss only the topmost Retail layer.
          if (
            fieldOpen ||
            (event.target instanceof HTMLInputElement &&
              event.target.role === "combobox")
          ) {
            event.preventDefault();
            event.stopPropagation();
            if (!fieldOpen) return close();
            setFieldOpen(false);
            setFieldSearch("");
          }
        }}
        onCompositionStart={() => {
          composing.current = true;
        }}
        onCompositionEnd={() => {
          composing.current = false;
        }}
        onSubmit={(event) => {
          event.preventDefault();
          if (composing.current) return;
          setSubmitted(true);
          if (condition && !validate(condition, intent))
            onSubmit(condition, known);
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
            <div ref={fieldSelector} className={styles.field}>
              <SearchableCombobox
                placeholder="Tìm trường lọc…"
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
                status={
                  items.length
                    ? { kind: "ready" }
                    : { kind: "empty", message: "Không tìm thấy trường lọc." }
                }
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
                  data-filter-focus={present || undefined}
                  picker="accent"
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
              {field !== "customerId" && (
                <span className={styles.fieldLabel}>Giá trị</span>
              )}
              {field === "customerId" || field === "logisticsStage" ? (
                <div
                  role="group"
                  aria-label={filterFields[field].label}
                  {...description("selected")}
                  onBlur={leave("selected")}
                >
                  {editor()}
                </div>
              ) : (
                editor()
              )}
            </div>
          )}
          {error &&
            (!numericField || present || issue?.target === "currency") && (
              <p id={`${id}-error`} className={styles.error} role="alert">
                {error}
              </p>
            )}
          {condition &&
            !error &&
            !present &&
            !numericField &&
            field !== "customerId" &&
            field !== "hasCustomer" &&
            !(field === "trackingCode" && isSet(operator) && !preservedBatch) &&
            operator !== Op.PRESET && (
              <p className={styles.hint}>
                {isDateField(field) && operator === Op.BETWEEN
                  ? `${draft.first} – hết ${draft.last}`
                  : filterSummary(condition)}
              </p>
            )}
        </div>
        <footer className={styles.footer}>
          <Button variant="secondary" onClick={close}>
            Hủy
          </Button>
          <Button
            variant="navy"
            type="submit"
            disabled={!condition || Boolean(issue)}
          >
            {intent.condition ? "Lưu thay đổi" : "Thêm điều kiện"}
          </Button>
        </footer>
      </form>
      <div ref={setPortal} />
    </>
  );
}
