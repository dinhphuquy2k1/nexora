import { useEffect, useRef, useState } from "react";
import { Overlay, SearchableCombobox } from "@nexora/ui";
import {
  DATASET,
  type FixtureEntity,
} from "./searchable-combobox-fixture-data";

export const HYDRATION_SCENARIOS = [
  "closed",
  "closed-selected",
  "initial-open",
  "initial-open-dialog",
  "required-disabled",
] as const;
type HydrationScenario = (typeof HYDRATION_SCENARIOS)[number];

export function HydrationProbeApp({
  scenario,
}: {
  scenario: HydrationScenario;
}) {
  const initialSelected = scenario === "closed-selected" ? DATASET[0] : null;
  const initialOpen =
    scenario === "initial-open" || scenario === "initial-open-dialog";
  const [selected, setSelected] = useState<FixtureEntity | null>(
    initialSelected,
  );
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(initialOpen);
  const [dialogOpen, setDialogOpen] = useState(
    scenario === "initial-open-dialog",
  );
  const [changeCalls, setChangeCalls] = useState(0);
  const [searchCalls, setSearchCalls] = useState(0);

  const output = useRef<HTMLOutputElement>(null);
  useEffect(() => {
    output.current?.setAttribute("data-hydration-committed", "true");
  }, []);

  const filtered = DATASET.slice(0, 8).filter(
    (i) =>
      !search.trim() || i.name.toLowerCase().includes(search.toLowerCase()),
  );

  const control = (
    <SearchableCombobox<FixtureEntity>
      id="hydration-input"
      name="hydratedChoice"
      label="Hydration Combobox"
      placeholder="Tìm hồ sơ..."
      items={filtered}
      value={selected}
      onChange={(next) => {
        setSelected(next);
        setChangeCalls((c) => c + 1);
        setSearch("");
      }}
      searchValue={search}
      onSearchChange={(q) => {
        setSearch(q);
        setSearchCalls((c) => c + 1);
      }}
      open={open}
      onOpenChange={setOpen}
      getItemKey={(i) => i.id}
      getItemLabel={(i) => i.name}
      required={scenario === "required-disabled"}
      disabled={scenario === "required-disabled"}
      status={{ kind: "ready" }}
      pagination={{ kind: "complete", total: filtered.length }}
      datasetKey={`hydration|${scenario}|${search}`}
    />
  );

  return (
    <main style={{ padding: 16 }}>
      {scenario === "initial-open-dialog" ? (
        <Overlay
          open={dialogOpen}
          onDismiss={() => setDialogOpen(false)}
          label="Hydration Dialog"
        >
          <div style={{ padding: 16 }}>{control}</div>
        </Overlay>
      ) : (
        control
      )}
      <StrictModeProbe />
      <output ref={output} data-hydration-state>
        {JSON.stringify({
          scenario,
          open,
          dialogOpen,
          selectedId: selected?.id ?? null,
          search,
          changeCalls,
          searchCalls,
        })}
      </output>
    </main>
  );
}

export function StrictModeProbe() {
  useEffect(() => {
    const win = window as {
      __strictProbe?: { setups: number; cleanups: number };
    };
    win.__strictProbe ??= { setups: 0, cleanups: 0 };
    win.__strictProbe.setups += 1;
    return () => {
      win.__strictProbe ??= { setups: 0, cleanups: 0 };
      win.__strictProbe.cleanups += 1;
    };
  }, []);
  return null;
}
