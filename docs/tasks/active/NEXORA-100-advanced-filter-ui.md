# NEXORA-100 · Retail Advanced Filter UI

Status: IN PROGRESS
Capability: IMPLEMENTED
Verification: PARTIALLY VERIFIED

## Design Review & Reuse Decision

Task ID: NEXORA-100
Task Reference: docs/tasks/active/NEXORA-100-advanced-filter-ui.md
Classification: SIGNIFICANT
Plan revision: rev-2026-12-28-wp4-v3
Reviewed baseline: 2ebe74f77c477aaccb4428b1ecaf55b27b930e7d
Design Snapshot: docs/tasks/design-reviews/NEXORA-100-rev-2026-12-28-wp4-v3.md
Design SHA-256: d9562c8b36cfe7d0c6e57e0680ea2134e73330e2ed5231558419e1e28f6b83e1

### Round 1 pre-code review

The [v3 audit and plan](../design-reviews/NEXORA-100-rev-2026-12-28-wp4-v3.md)
extends v2 on the clean PR #95 head. F01 separates current Create from
Duplicate in RetailSavedFilters and RetailAppliedFilters and selects the
returned baseline by intent. F02 replaces raw JSON dirty checks with
applySavedFilters and filterIdentity in query.ts. F03 keeps the modal draft
through 409 and uncertain writes, separates GET errors and verifies SDK
responses before changing saved-filter-api.ts. F04 tests the existing
applyRetailFilters timer, navigation, budget and epoch guards before changing
any failing path. Editor draft, applied query and server record stay
independent. Stale results, unintended replay and wrong-ID updates are the
primary risks. Use native Web tests A01–D05 and the Retail Chromium runner
with separate disposable authenticated checks. No SPEC or ZIP was supplied
for this revision. The historical evidence below belongs to v2.

The [WP4 design snapshot](../design-reviews/NEXORA-100-rev-2026-12-16-wp4-v2.md)
records the reuse and token matrices, scope, reference provenance and checks.
[WP3](../completed/NEXORA-098-saved-filter-preferences.md) established the saved
wire budget and recovery policy. [NEXORA-099](NEXORA-099-main-branch-enforcement.md)
retains the external owner gate. This task does not set a record quota.

### Reuse & Design Audit Matrix

| Component         | Existing implementations                                                | Domain owner                  | Reuse alternatives                               | Selected approach                                           | Rationale                                              | Risks                                       | Verification                                       |
| ----------------- | ----------------------------------------------------------------------- | ----------------------------- | ------------------------------------------------ | ----------------------------------------------------------- | ------------------------------------------------------ | ------------------------------------------- | -------------------------------------------------- |
| Filter surface    | `FilterPopoverShell`, `Button`, `SearchableCombobox`, `Overlay`         | Web application and shared UI | Native inputs, existing shell or copied portal   | Existing primitives with scoped anchored editor composition | One disclosure owner and shared interaction policy     | Nested focus and geometry                   | Browser focus, position and visual regions         |
| Search            | `useRetailQuery`, `shipmentListQuery`, `useShipmentRead`, Workspace SDK | Retail                        | URL only, duplicate loader or existing lifecycle | Memory criteria and full typed request reuse                | Preserve scoped navigation and current admission logic | Old responses and URL migration             | Native tests and authenticated HTTP                |
| Saved preferences | Filter Preferences v3 and Workspace SDK                                 | Retail                        | Mock store, generic settings or actual API       | On-demand CRUD with revision checks                         | Resource and query lifecycles are independent          | Stale edits and ambiguous mutation outcomes | HTTP cases, conflict controls and transport limits |

## Domain invariants and Tactical DDD boundaries

Shipment owns Search and the result population. Preferences owns saved wire
criteria and revision checking. The Retail UI owns draft/applied coordination
and display. Customer options provide labels and IDs under the existing owner
scope. Assignment and Sharing retain their settled-read authorization gates.

## Documentation Impact

Documentation Impact: REQUIRED

### Changed facts

The Retail feature owns the editor draft, applied memory criteria and saved
preference interactions. It sends full typed queries through the Workspace
SDK. The front-end tests distinguish authenticated HTTP results from fixture
and visual evidence. The API Contract remains authoritative for wire semantics.

### Canonical owners

- docs/architecture/frontend.md
- docs/operations/testing.md
- docs/architecture/design-system.md
- docs/architecture/reusable-components.md

### Documentation verification

- `pnpm docs:check`
- `pnpm preflight:check`

## Evidence

| Claim                  | Evidence                                                                                                                                                          | Date       | Result |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- | ------ |
| Baseline and reference | Verified latest main and PR94 merge at `bca816e73d89df221b533736267dda04d8d6fe50`. Both ZIP and SPEC raw digests match the owner inputs recorded in the snapshot. | 2026-12-16 | PASS   |

## Visual acceptance

The prototype ran from the original ZIP and the application at the authenticated Retail route. Captures used Chromium 156, Inter, 100% zoom, device scale factor 1, desktop 1440×900 and mobile 390×844. The reference used 81 prototype Shipments. Nexora used 32 synthetic Shipments and real Customer and Preference reads, with an injected HTTP 503 for the Preference error presentation. The capture IDs identify the matching interaction states. V03 and V07 also use the supplied screenshots. Rows marked FAIL still have differences for owner review. Raw reference assets stay outside Git. Foundation publishes actual Pager and Retail fixture captures in its existing browser artifacts.

| ID  | Reference source and capture                   | Nexora region and capture                          | Difference                                                                                                        | Visual result |
| --- | ---------------------------------------------- | -------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- | ------------- |
| V01 | `RetailPackagesView.tsx`, V01                  | Retail command deck, V01                           | Control order retained. Shell, totals and toolbar offsets reflect the Retail route.                               | FAIL          |
| V02 | `FilterEditorPopover.tsx`, V02                 | `RetailFilterPopover`, V02                         | Width 440px and radius 12px. Shared Combobox, initial focus and body height differ.                               | FAIL          |
| V03 | Editor and supplied weight screenshot, V03     | `RetailFilterPopover`, V03                         | Empty value, `kg` and disabled action present. Shared input fill, typography and height differ.                   | FAIL          |
| V04 | Editor, V04                                    | `RetailFilterPopover`, V04                         | Valid summary and navy action present. Vertical geometry differs.                                                 | FAIL          |
| V05 | Editor, V05                                    | `RetailFilterPopover`, V05                         | Error and disabled action verified. Error tone and wrapping differ.                                               | FAIL          |
| V06 | `FilterValueEditors.tsx`, V06                  | `RetailFilterPopover`, V06                         | Two radio cards with icons and descriptions. Confirmation is required before removing existing customer criteria. | FAIL          |
| V07 | Editor and supplied date screenshot, V07       | `RetailFilterPopover`, V07                         | Width 480px, eight options, orange selection. Canonical 36px controls differ from 32px reference presets.         | FAIL          |
| V08 | Editor, V08                                    | `RetailFilterPopover`, V08                         | Two date inputs and native calendars. Clear affordance and spacing differ.                                        | FAIL          |
| V09 | `FilterFieldSelector.tsx`, V09                 | SearchableCombobox, V09                            | Groups and keyboard navigation present. Search placement and option geometry differ.                              | FAIL          |
| V10 | `CustomerMultiSelect.tsx`, V10                 | `FilterCustomerOptions`, V10                       | Width 500px. Pager and status-badge styling differ.                                                               | FAIL          |
| V11 | Customer selector, V11                         | `FilterCustomerOptions`, V11                       | Selected rows offer direct removal and preserve missing IDs. Tab and row styling differ.                          | FAIL          |
| V12 | Customer selector, V12                         | `FilterCustomerOptions`, V12                       | Indeterminate state verified. Pager, status and row heights differ.                                               | FAIL          |
| V13 | `FilterValueEditors.tsx`, V13                  | `RetailFilterPopover`, V13                         | Width 480px. Count presentation and textarea spacing differ.                                                      | FAIL          |
| V14 | Editor, V14                                    | `RetailFilterPopover`, V14                         | Width 464px. Editable ISO currency covers the API's accepted codes. The prototype uses a fixed list.              | FAIL          |
| V15 | `ActiveFilterBar.tsx`, V15                     | `RetailAppliedFilters`, V15                        | Canonical amber chips and action styles differ from the prototype blue chips and red reset.                       | FAIL          |
| V16 | `SavedFiltersPopover.tsx`, V16                 | `RetailSavedFilters`, V16                          | Width 400px. Seeded record counts, metadata and row-action disclosure differ.                                     | FAIL          |
| V17 | `SavedFilterModals.tsx`, V17 create and rename | Shared Overlay, V17 create and rename              | Native modal, preview and spacing differ.                                                                         | FAIL          |
| V18 | Saved dialogs, V18 delete and conflict         | Shared Overlay, V18 delete and live HTTP 409       | Explicit recovery choices present. Conflict feedback is inline and Delete uses the standard action palette.       | FAIL          |
| V19 | Editor, V19 mobile                             | `RetailFilterPopover`, V19                         | Width 366px at 390px. Footer visible and reachable. Body height and toolbar layout differ.                        | FAIL          |
| V20 | Saved list, V20 loading, empty and error       | `RetailSavedFilters`, V20 loading, empty and error | Nexora states observed. Loading duration and row counts differ.                                                   | FAIL          |

### Implementation token mapping

| Property            | Reference                                            | Nexora mapping                                                                                                  | Difference                                                                                   |
| ------------------- | ---------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| Primary and hover   | Navy `#172B4D`, `#1E3A5F`                            | `Button` appearance `navy`, `--color-primary`, `--color-primary-hover`                                          | The existing `primary` default is orange. The added shared appearance owns the navy states.  |
| Selected and focus  | Orange `#F58A24` and pale orange                     | `--color-accent`, `--color-accent-light`, shared focus tokens                                                   | Native Radio and shared Combobox preserve their focus behavior.                              |
| Border and radius   | Slate `#CBD5E1`, 12px panel, 8px input               | `--color-border-subtle`, `--radius-lg`, `--control-border`, `--control-radius`                                  | This mapping corrects the strong-border token name in the immutable plan.                    |
| Surface and shadow  | White panel, muted footer and shadow                 | `--color-surface`, `--color-surface-muted`, `--shadow-lg`                                                       | Native modal backdrop and existing shared control fills differ.                              |
| Type and spacing    | Inter and compact controls                           | Inter, `--type-small-size`, `--type-card-heading-size` and canonical control sizing                             | Default shared controls retain 14px type and 36px height.                                    |
| Disabled and error  | Muted disabled submit and rose validation            | `--control-disabled-border`, `--control-disabled-text`, `--color-status-error-text`, `--control-invalid-border` | Validation tone and wrapping differ.                                                         |
| Scroll and position | Bounded body, accessible footer, mobile bottom inset | Shared positioned shell, native overflow and CSS Modules                                                        | Footer is outside editor-body scroll. Existing Retail shell has a different anchor position. |

### Scope and verification

- The diff contains the WP3 closure, immutable WP4 snapshots, Retail frontend, scoped shared controls, canonical documentation and regression fixtures. The pull request Files changed view lists the complete manifest.
- The editor, customer options, applied filters, linkage confirmation and saved preferences replace the legacy registry, disabled trigger and URL-owned clauses. Assignment, Sharing and table selection retain the settled-read gates. The shared control appearance has no default-consumer change.
- Backend, schema, migrations, generated SDK and dependencies remain at the merged base. Record quota remains deferred. Visual deviations require owner review, and NEXORA-099 remains an external owner gate.
- Signed PostgreSQL verification passed 43 Shipment and 47 observation tests. Authenticated local Chromium exercised typed HTTP Search, cross-page and mixed Customer selection up to 100 IDs, top-layer confirmation, saved CRUD, duplicate names, 409 resolution, literal tracking values and HTTP 413. It observed Workspace session recovery after HTTP 401, Search during a Preference 503 and recovery after a committed POST lost its response.
- The canonical Retail browser run exposed two layout regressions while adding toolbar controls. The start group wraps with enough room for a tracking code at 650 px. Empty results reserve the vertical scrollbar gutter so the sticky state remains centered in the visible scrollport. Existing refresh and loading assertions cover actual memory criteria and account for the applied filter strip.
- The local Docker wrapper reached the migrate build and failed with `ResourceExhausted` and `no space left on device` on rootless VFS. Hosted Foundation Docker verification is tracked separately.
