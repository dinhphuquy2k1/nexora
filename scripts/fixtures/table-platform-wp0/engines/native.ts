import {
  byId,
  MAX_WIDTH,
  MIN_WIDTH,
  TOTAL,
  type Engine,
  type EngineOptions,
  type Pin,
} from "./model";

export const engineName = "native";

export function useEngine({
  rows,
  layout,
  selection,
  select,
  selectionEnabled,
  setLayout,
}: EngineOptions): Engine {
  const allowed = layout.order.filter((id) => layout.visibility[id]);
  const start = layout.pinning.start.filter((id) => allowed.includes(id));
  const end = layout.pinning.end.filter((id) => allowed.includes(id));
  const center = allowed.filter(
    (id) => !start.includes(id) && !end.includes(id),
  );
  const width = (id: string) => layout.sizing[id] ?? byId[id].width;
  const ordered = [...start, ...center, ...end].map((id) => {
    const pin: Pin | false = start.includes(id)
      ? "start"
      : end.includes(id)
        ? "end"
        : false;
    let offset = 0;
    if (pin === "start")
      offset = start
        .slice(0, start.indexOf(id))
        .reduce((sum, key) => sum + width(key), 0);
    if (pin === "end")
      offset = end
        .slice(end.indexOf(id) + 1)
        .reduce((sum, key) => sum + width(key), 0);
    return { id, width: width(id), pin, offset };
  });
  const eligible = rows.filter((row) => selectionEnabled && row.eligible);
  const set = (ids: string[], checked: boolean) =>
    select((current) => ({
      ...current,
      ...Object.fromEntries(ids.map((id) => [id, checked])),
    }));

  return {
    columns: ordered,
    rows: rows.map((data) => ({
      data,
      id: data.id,
      checked: selection[data.id] === true,
      selectable: selectionEnabled && data.eligible,
      toggle: (event) => {
        if (selectionEnabled && data.eligible)
          set(
            [data.id],
            (event as { target: HTMLInputElement }).target.checked,
          );
      },
    })),
    rawAll:
      eligible.length > 0 &&
      eligible.every((row) => selection[row.id] === true),
    rawSome: eligible.some((row) => selection[row.id] === true),
    selectedModelSize: rows.filter((row) => selection[row.id] === true).length,
    rowCount: TOTAL,
    togglePage: (event) =>
      set(
        eligible.map(({ id }) => id),
        (event as { target: HTMLInputElement }).target.checked,
      ),
    hideTracking: () => {
      const column = byId.trackingCode;
      if ("required" in column && column.required) return;
      setLayout((current) => ({
        ...current,
        visibility: { ...current.visibility, trackingCode: false },
      }));
    },
    resize: (event) => {
      if (!("clientX" in event)) return;
      const startedX = event.clientX;
      const startedWidth = width("trackingCode");
      document.addEventListener(
        "mouseup",
        (mouseup) => {
          const next = Math.max(
            MIN_WIDTH,
            Math.min(MAX_WIDTH, startedWidth + mouseup.clientX - startedX),
          );
          setLayout((current) => ({
            ...current,
            sizing: { ...current.sizing, trackingCode: next },
          }));
        },
        { once: true },
      );
    },
  };
}
