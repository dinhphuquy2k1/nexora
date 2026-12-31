"use client";
import { useState } from "react";
import { getCurrentSessionEpoch } from "../../lib/api/workspace-auth.ts";
import { retainedLabels, type CustomerLabels } from "./filter-display.ts";
import type { FilterCondition } from "./filters.ts";
import { previewFilter } from "./filter-validation.ts";
import {
  applySavedFilters,
  areSavedConfigurationsEqual,
  savedConfiguration,
  setLinkage,
} from "./query.ts";
import type { FilterEditorIntent } from "./RetailFilterPopover.tsx";
import type { SavedIntent } from "./RetailSavedFilterDialog.tsx";
import type { SavedFilter } from "./saved-filter-api.ts";
import type { RetailQuery } from "./types.ts";

export function useRetailFilters(
  query: RetailQuery,
  readQuery: () => RetailQuery,
  apply: (query: RetailQuery) => boolean,
) {
  const [labels, setLabels] = useState<CustomerLabels>(() => new Map());
  const [editor, setEditor] = useState<FilterEditorIntent | null>(null);
  const [saved, setSaved] = useState<SavedIntent | null>(null);
  const [savedOpen, setSavedOpen] = useState(false);
  const [activeSaved, setActiveSaved] = useState<SavedFilter | null>(null);
  const [confirmation, setConfirmation] = useState<{
    before: RetailQuery;
    after: RetailQuery;
  } | null>(null);
  // The page can stay mounted while the Workspace changes. Reset before
  // rendering children so a new dialog never receives the previous intent.
  const epoch = getCurrentSessionEpoch();
  const [filterEpoch, setFilterEpoch] = useState(epoch);
  if (filterEpoch !== epoch) {
    setFilterEpoch(epoch);
    setLabels(new Map());
    setEditor(null);
    setSaved(null);
    setSavedOpen(false);
    setActiveSaved(null);
    setConfirmation(null);
  }
  const currentLabels =
    filterEpoch === epoch
      ? retainedLabels(query.filters, labels)
      : new Map<string, never>();
  if (filterEpoch === epoch && currentLabels.size !== labels.size)
    setLabels(currentLabels);
  const configuration = savedConfiguration(query);
  const dirty =
    activeSaved !== null &&
    !areSavedConfigurationsEqual(activeSaved.configuration, configuration);
  function commitCondition(
    condition: FilterCondition,
    intent: FilterEditorIntent,
    draftLabels: CustomerLabels,
  ) {
    if (epoch !== getCurrentSessionEpoch()) return false;
    const current = readQuery();
    const result = previewFilter(current, condition, intent);
    if (!result.ok) return false;
    if (result.confirm) {
      setConfirmation({ before: current, after: result.query });
      return false;
    }
    if (!apply(result.query)) return false;
    if (condition.field === "customerId") {
      setLabels(
        retainedLabels(
          result.query.filters,
          new Map([...currentLabels, ...draftLabels]),
        ),
      );
    }
    return true;
  }
  function validateCondition(
    condition: FilterCondition,
    intent: FilterEditorIntent,
  ) {
    const result = previewFilter(readQuery(), condition, intent);
    return result.ok ? undefined : result.issue;
  }
  function toggleUnlinked() {
    const current = readQuery();
    const next = current.quickFilter === "unlinked" ? undefined : "unlinked";
    if (next && current.filters.some(({ field }) => field === "customerId")) {
      setConfirmation({
        before: current,
        after: setLinkage(current, next, true),
      });
    } else apply(setLinkage(current, next));
  }
  function confirmUnlinked() {
    if (
      confirmation &&
      confirmation.before === readQuery() &&
      apply(confirmation.after)
    )
      setEditor(null);
    setConfirmation(null);
  }
  function onApply(record: SavedFilter) {
    const next = applySavedFilters(readQuery(), record.configuration);
    if (!next || !apply(next)) return false;
    setEditor(null);
    setActiveSaved(record);
    return true;
  }
  function onSaved(record: SavedFilter, kind: SavedIntent["kind"]) {
    setActiveSaved((active) =>
      kind === "create" ||
      kind === "update" ||
      (kind === "rename" && active?.id === record.id)
        ? record
        : active,
    );
  }
  function reset() {
    if (
      apply({
        ...readQuery(),
        status: "all",
        search: "",
        quickFilter: undefined,
        filters: [],
        page: 1,
      })
    ) {
      setEditor(null);
      setActiveSaved(null);
    }
  }
  return {
    labels: currentLabels,
    editor,
    setEditor,
    saved,
    setSaved,
    activeSaved,
    dirty,
    configuration,
    setSavedOpen,
    overlayOpen: Boolean(editor || saved || savedOpen || confirmation),
    confirmation,
    cancelConfirmation: () => setConfirmation(null),
    confirmUnlinked,
    commitCondition,
    validateCondition,
    toggleUnlinked,
    clearSearch: () => apply({ ...readQuery(), search: "", page: 1 }),
    onApply,
    onSaved,
    onRemoved: (id: string) => {
      setActiveSaved((active) => (active?.id === id ? null : active));
    },
    clearFilter: (index: number) => {
      const current = readQuery();
      return apply(
        index === -1
          ? setLinkage(current, undefined)
          : {
              ...current,
              filters: current.filters.filter((_, at) => at !== index),
              page: 1,
            },
      );
    },
    reset,
  };
}
