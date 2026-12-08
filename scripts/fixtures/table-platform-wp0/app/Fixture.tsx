"use client";

import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { Checkbox } from "./Controls";
import { engineName, useEngine } from "./engine";
import {
  byId,
  defaultLayout,
  EMPTY,
  FILTERED,
  MAX_WIDTH,
  MIN_WIDTH,
  PAGES,
  TOTAL,
  preset,
  type Layout,
  type Selection,
  type SelectionUpdate,
  type Engine,
  type EngineOptions,
} from "./model";

type ReadMode =
  | "ready"
  | "loading"
  | "empty"
  | "ineligible"
  | "error"
  | "stale"
  | "denied";
const status = {
  ready: "Trang được chấp nhận",
  loading: "Đang tải",
  empty: "Không có kết quả",
  ineligible: "Hàng chưa đủ điều kiện",
  error: "Lỗi đọc giả lập",
  stale: "Đang xác minh lại trang",
  denied: "Quyền truy cập đã hết",
};

function pinStyle(pin: "start" | "end" | false, offset: number): CSSProperties {
  if (!pin) return {};
  return pin === "start"
    ? { insetInlineStart: offset }
    : { insetInlineEnd: offset };
}

function EngineView({
  options,
  children,
}: {
  options: EngineOptions;
  children: (engine: Engine) => ReactNode;
}) {
  return children(useEngine(options));
}

export default function Fixture() {
  const [page, setPage] = useState(0);
  const [filter, setFilter] = useState(false);
  const [mode, setMode] = useState<ReadMode>("ready");
  const [mounted, setMounted] = useState(true);
  const [selection, setSelection] = useState<Selection>({});
  const [layout, setLayout] = useState<Layout>(defaultLayout);
  const [replays, setReplays] = useState(0);
  const [epoch, setEpoch] = useState(1);
  const request = useRef(0);
  useEffect(() => {
    setReplays((current) => current + 1);
  }, []);

  function select(update: SelectionUpdate) {
    setSelection((current) =>
      Object.fromEntries(
        Object.entries(typeof update === "function" ? update(current) : update)
          .filter(([, value]) => value === true)
          .map(([id]) => [id, true] as const),
      ),
    );
  }
  function changeMode(next: ReadMode) {
    request.current++;
    setMode(next);
    if (next === "denied") setSelection({});
  }
  function navigate(index: number, filtered: boolean) {
    const generation = ++request.current;
    setMode("loading");
    setTimeout(() => {
      if (generation !== request.current) return;
      setPage(index);
      setFilter(filtered);
      setMode("ready");
    }, 90);
  }
  const accepted = mounted && (mode === "ready" || mode === "ineligible");
  let rows = EMPTY;
  if (mounted && mode === "ineligible")
    rows = PAGES[page].filter((row) => !row.eligible);
  if (mounted && (mode === "ready" || mode === "stale"))
    rows = filter && page === 0 ? FILTERED : PAGES[page];
  const options = {
    pageIndex: page,
    rows,
    selection,
    select,
    layout,
    setLayout,
    selectionEnabled: accepted,
  };
  const total = Object.keys(selection).length;
  const resize = (delta: number) =>
    setLayout((current) => {
      const previous = current.sizing.trackingCode ?? byId.trackingCode.width;
      const width = Math.max(MIN_WIDTH, Math.min(MAX_WIDTH, previous + delta));
      return { ...current, sizing: { ...current.sizing, trackingCode: width } };
    });

  return (
    <EngineView key={mounted ? "mounted" : "unmounted"} options={options}>
      {(engine) => {
        const visible = engine.columns;
        const inPage = engine.rows.filter(
          (row) => row.selectable && row.checked,
        ).length;
        const eligible = engine.rows.some((row) => row.selectable);
        const all = accepted && eligible && engine.rawAll;
        const mixed = accepted && eligible && engine.rawSome && !all;
        return (
          <main
            data-engine={engineName}
            data-replays={replays}
            data-mode={mode}
          >
            <header>
              <h1>WP0 · Bảng kiện hàng</h1>
              <p>Dữ liệu kiểm thử · Trang {page + 1}</p>
              <output
                data-selection={`${total}/${inPage}`}
                data-model-selected={engine.selectedModelSize}
                data-engine-some={engine.rawSome}
              >
                Đã chọn {total} mục · {inPage} trên trang hiện tại ·{" "}
                {total - inPage} ở trang khác hoặc chưa hiển thị
              </output>
            </header>
            <section aria-label="Bộ điều khiển fixture" className="tools">
              <button
                type="button"
                data-probe="previous"
                onClick={() => navigate(0, filter)}
              >
                Trang 1
              </button>
              <button
                type="button"
                data-probe="next"
                onClick={() => navigate(1, filter)}
              >
                Trang 2
              </button>
              <button
                type="button"
                data-probe="filter"
                onClick={() => navigate(0, !filter)}
              >
                Đổi bộ lọc
              </button>
              <button
                type="button"
                data-probe="false-entry"
                onClick={() =>
                  select((current) => ({ ...current, ignored: false }))
                }
              >
                Thử mục false
              </button>
              <button
                type="button"
                data-probe="remount"
                onClick={() => setMounted((current) => !current)}
              >
                Đóng/mở renderer
              </button>
              <button
                type="button"
                data-probe="owner"
                onClick={() => {
                  request.current++;
                  setSelection({});
                  setEpoch((n) => n + 1);
                  setMode("ready");
                }}
              >
                Đổi workspace {epoch}
              </button>
              {(
                [
                  "ready",
                  "loading",
                  "empty",
                  "ineligible",
                  "error",
                  "stale",
                  "denied",
                ] as const
              ).map((key) => (
                <button
                  type="button"
                  key={key}
                  data-probe={key}
                  onClick={() => changeMode(key)}
                >
                  {status[key]}
                </button>
              ))}
              {(["all", "basic", "default"] as const).map((key) => (
                <button
                  type="button"
                  key={key}
                  data-probe={`preset-${key}`}
                  onClick={() =>
                    setLayout((current) => ({
                      ...current,
                      visibility: preset(key),
                    }))
                  }
                >
                  {key}
                </button>
              ))}
              <button
                type="button"
                data-probe="hide-tracking"
                onClick={engine.hideTracking}
              >
                Thử ẩn mã vận đơn
              </button>
              <button
                type="button"
                data-probe="hide-carrier"
                onClick={() =>
                  setLayout((current) => ({
                    ...current,
                    visibility: { ...current.visibility, carrier: false },
                  }))
                }
              >
                Ẩn hãng
              </button>
              <button
                type="button"
                data-probe="pin-end"
                onClick={() =>
                  setLayout((current) => ({
                    ...current,
                    pinning: { ...current.pinning, end: ["totalAmountVND"] },
                  }))
                }
              >
                Ghim tổng tiền
              </button>
              <button
                type="button"
                data-probe="order"
                onClick={() =>
                  setLayout((current) => ({
                    ...current,
                    order: [
                      "productName",
                      "customer",
                      ...current.order.filter(
                        (key) => key !== "productName" && key !== "customer",
                      ),
                    ],
                  }))
                }
              >
                Đưa sản phẩm lên trước
              </button>
              <button
                type="button"
                data-probe="reset-layout"
                onClick={() => setLayout(defaultLayout())}
              >
                Đặt lại cột
              </button>
              <button
                type="button"
                data-probe="resize-key"
                onKeyDown={(event) => {
                  if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
                    event.preventDefault();
                    resize(event.key === "ArrowRight" ? 16 : -16);
                  }
                }}
              >
                Đổi cỡ mã vận đơn bằng phím mũi tên
              </button>
            </section>
            <div
              className="viewport"
              data-viewport
              role="region"
              aria-label="Bảng cuộn"
              tabIndex={0}
            >
              <button
                type="button"
                className="focusAnchor"
                data-probe="focus-start"
              >
                Đến vùng bảng
              </button>
              <table
                style={{
                  width: visible.reduce((sum, col) => sum + col.width, 0),
                }}
              >
                <caption className="visuallyHidden">Kiện hàng WP0</caption>
                <colgroup>
                  {visible.map((col) => (
                    <col
                      key={col.id}
                      data-column={col.id}
                      style={{ width: col.width }}
                    />
                  ))}
                </colgroup>
                <thead>
                  <tr>
                    {visible.map((col) => (
                      <th
                        key={col.id}
                        scope="col"
                        data-column={col.id}
                        data-pin={col.pin || undefined}
                        style={pinStyle(col.pin, col.offset)}
                      >
                        {col.id === "selection" ? (
                          <Checkbox
                            aria-label="Chọn trang hiện tại"
                            data-probe="select-page"
                            checked={all}
                            disabled={!accepted || !eligible}
                            ref={(el) => {
                              if (el) el.indeterminate = mixed;
                            }}
                            onChange={engine.togglePage}
                          />
                        ) : (
                          byId[col.id].label
                        )}
                        {col.id === "trackingCode" && (
                          <button
                            type="button"
                            className="resizeHandle"
                            aria-label="Kéo để đổi cỡ cột"
                            data-probe="resize-pointer"
                            onMouseDown={engine.resize}
                            onTouchStart={engine.resize}
                          >
                            ⋮
                          </button>
                        )}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {mode === "loading" &&
                    mounted &&
                    Array.from({ length: 5 }, (_, index) => (
                      <tr key={index} data-skeleton="true">
                        {visible.map((col) => (
                          <td
                            key={col.id}
                            data-column={col.id}
                            data-pin={col.pin || undefined}
                            style={pinStyle(col.pin, col.offset)}
                          >
                            <span className="placeholder" />
                          </td>
                        ))}
                      </tr>
                    ))}
                  {mode !== "loading" && engine.rows.length === 0 && (
                    <tr>
                      <td colSpan={visible.length}>
                        {mounted ? status[mode] : "Renderer đã đóng"}
                      </td>
                    </tr>
                  )}
                  {engine.rows.map((row) => (
                    <tr
                      key={row.id}
                      data-track={row.data.tracking}
                      data-row-id={row.id}
                    >
                      {visible.map((col) => (
                        <td
                          key={col.id}
                          data-column={col.id}
                          data-pin={col.pin || undefined}
                          style={pinStyle(col.pin, col.offset)}
                        >
                          {col.id === "selection" ? (
                            <Checkbox
                              aria-label={`Chọn ${row.data.tracking}`}
                              checked={row.checked}
                              disabled={!row.selectable}
                              onChange={row.toggle}
                            />
                          ) : (
                            (row.data.values[col.id] ?? "—")
                          )}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <section aria-label="Thẻ kiện hàng" className="cards">
              {engine.rows.map((row) => (
                <article key={row.id} data-card>
                  <Checkbox
                    aria-label={`Chọn ${row.data.tracking}`}
                    checked={row.checked}
                    disabled={!row.selectable}
                    onChange={row.toggle}
                  />
                  <div>
                    <strong>{row.data.tracking}</strong>
                    <div>{row.data.values.productName}</div>
                    <small>{row.data.values.customer}</small>
                  </div>
                </article>
              ))}
            </section>
            <footer data-total={engine.rowCount}>
              Tổng số máy chủ mô phỏng {engine.rowCount} · 10 / trang
            </footer>
          </main>
        );
      }}
    </EngineView>
  );
}
