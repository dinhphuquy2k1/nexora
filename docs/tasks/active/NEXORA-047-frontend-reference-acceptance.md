# NEXORA-047 — Frontend reference acceptance

Status: PLANNED
Capability: PLANNED
Verification: NOT VERIFIED

## Origin

[NEXORA-031](../completed/NEXORA-031-full-frontend-migration.md) M5 acceptance items (all 77 v8 interaction dispositions; reference-versus-target screenshot/DOM acceptance at 1440x900, 1280x800, 1024x768, 768x1024, 390x844, 375x812; owner visual acceptance) and [NEXORA-033](../completed/NEXORA-033-carrier-connections-ui.md) source ZIP comparison.

## Scope

one acceptance sweep against the reference design with retained evidence; fixes found become separate tasks.

## Documentation Impact

Documentation Impact: NONE

### Reason

Planning stub; impact is assessed when the task starts.

## Evidence

| Claim                                                                     | Evidence                                    | Date       | Result |
| ------------------------------------------------------------------------- | ------------------------------------------- | ---------- | ------ |
| Follow-up scope recorded from NEXORA-031 M5 and NEXORA-033 ZIP comparison | Created by NEXORA-043 task closure (PR #42) | 2026-11-12 | PASS   |

## NEXORA-055 closure follow-up

Retain manual Retail visual/reference acceptance and the named
RETAIL_SERVICE_CATALOG_PRESENTATION redesign prerequisite as PLANNED/NOT VERIFIED.
Owner-confirmed packing-service meanings are already implemented; this follow-up
does not reopen their mappings or certify visual acceptance. See
[NEXORA-055](../completed/NEXORA-055-shipment-services.md) closure evidence.

## NEXORA-064 closure follow-up

Retain manual visual acceptance for `NEXORA-064` `v3` design-system refinement (`36/40/48px` controls, `12px` table density, semantic heading/body typography isolation, `RetailColumnPicker` search accessory/typography, rendered segmented controls, `Textarea` `rows=1/2/3/6`, and `44.5px` Customer loading/data row parity) as `PLANNED` / `NOT VERIFIED`. PR #63 (`refactor/design-system-refinement`) merged with `reviews: []` and `comments: []` (pre-merge formal independent review object not recorded; CI Foundation runs `45925007801` and `45928559468` verified automated DOM/CDP assertions only). See [NEXORA-064](../completed/NEXORA-064-design-system-refinement.md) closure evidence.

## NEXORA-077 closure follow-up

Retain manual visual acceptance and approved ZIP (3) source comparison (`e5c253fecd9ee0d9a97b6572d80cd9e704b226182f0466e8acaba3cb78369fe`, deferred F01 and owner visual sign-off) for `NEXORA-077` as `PLANNED` / `NOT VERIFIED`. Automated Chromium and CI checks passed through post-merge `main` Foundation `47310077697`. See [NEXORA-077](../completed/NEXORA-077-retail-customer-column.md) closure evidence.

## NEXORA-079 closure follow-up

Retain physical mobile virtual keyboard testing and manual screen-reader (`NVDA`/`VoiceOver`/`TalkBack`) verification for Shared `SearchableCombobox` as `PLANNED` / `NOT VERIFIED`. Automated SSR, real `hydrateRoot()`, `<StrictMode>`, native form/`Overlay`, `PortalTarget`, Chromium AX tree, Docker fixture build, and hosted `main` CI checks passed through merge commit `39b7a893c1a5051386f5daf4396f8c9a45edd730`. See [NEXORA-079](../completed/NEXORA-079-shared-searchable-combobox.md) closure evidence.

## NEXORA-080 closure follow-up

Task 04 manual owner acceptance for the Retail Shipment Customer Assignment
modal remains PLANNED / NOT VERIFIED. Use the
[Task 04 manual checklist](../completed/NEXORA-080-shipment-customer-assignment-modal.md#task-04-manual-owner-acceptance)
to review direct and same-document navigation, assignment and reassignment,
overlay exclusivity, keyboard focus, and recovery in the mounted page. Physical
mobile virtual keyboard and manual NVDA, VoiceOver and TalkBack checks also
remain PLANNED / NOT VERIFIED. The automated post-merge Foundation run covers
the merged source and does not record owner acceptance.
