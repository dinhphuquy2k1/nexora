/** Domain-neutral Web table mechanics; feature controls remain authoritative. */
import {
  columnVisibilityFeature,
  rowSelectionFeature,
  tableFeatures,
} from "@tanstack/react-table";

export const listTableFeatures = tableFeatures({
  columnVisibilityFeature,
  rowSelectionFeature,
});
