# NEXORA-084 · Table platform feasibility v2

Task ID: NEXORA-084
Classification: SPIKE
Plan revision: rev-2026-12-08-table-platform-wp0-v2
Reviewed baseline: d4166d04cd1231493f0811f3fd62c7108876ece1

## Material geometry delta before edit

The [v1 plan](NEXORA-084-rev-2026-12-08-table-platform-wp0-v1.md) remains the
source for scope, source inventory, eight-field reuse audit, fixture versions,
ownership and full acceptance matrix. Independent visual review found a
classic-scrollbar transition in the common renderer. The loaded and
skeleton widths matched in the first browser passes. The end pin can move
one scrollbar gutter as the shorter skeleton loses vertical overflow,
even with the CSS gutter reservation. This is a common fixture concern
across both engines and the native baseline.

Use a fixture-local explicit vertical scroll track across loaded and
skeleton states. Keep horizontal overflow automatic. Assert matching
horizontal scroll and absolute cell boundaries as well as track widths
from loaded to skeleton at the same viewport. Rerun native, v8 and v9 on
the same clean sources. Keep the screenshot and evidence of the earlier
geometry separately as historical provenance. This revision changes test
renderer geometry and its acceptance oracle only.

Clear the combined comparison when starting the complete matrix and verify
the clean source binding before accepting its outcome. Describe dev replay as
a check of the two library adapters. The declared WP0 production boundaries
and canonical document owners remain the same.
