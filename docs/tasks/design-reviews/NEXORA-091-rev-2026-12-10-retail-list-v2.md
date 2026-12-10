# NEXORA-091 · Retail list review fixes

Task ID: NEXORA-091
Classification: SIGNIFICANT
Plan revision: rev-2026-12-10-retail-list-v2
Reviewed baseline: bf6d8210ecddf2335bfa6b3ba4104fbe77132524
Documentation Impact: REQUIRED

[Revision v1](NEXORA-091-rev-2026-12-10-retail-list-v1.md) records the original migration.

| Finding  | Reuse decision                                                                                                                                                                                         | Verification                                                                                                   |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------- |
| F01, F03 | Keep Shared Button and the described disabled Share action. Use native disabled to bypass the tab order and inherit the hover guard. Preserve the feature's subdued appearance.                        | Chromium checks a full page, AX state, Tab, Eye focus, hover and request counts.                               |
| F02      | Keep the accepted-read admission token and current epoch/revision guards. Reproduce committed-search restoration, same-value handler delivery and batched revert before choosing a minimal correction. | Actual row toggles after restoration and unchanged commit/scope guards.                                        |
| F04, F05 | Document selection as user intent for the effective server dataset. Retain off-page IDs on ordinary reads, explicit refresh reset and presentation-only legacy filters.                                | Existing browser fixture with off-page retry and legacy/invalid query cases.                                   |
| F06      | Reuse Retail fixture and CDP timing for 100-row pages and a 1,000-ID population.                                                                                                                       | Toggle, page select/deselect, clear, page-size and breakpoint checks with request counts and reported timings. |
| F07, F08 | Keep review evidence tied to exact HEAD. Record independent review status and repository protection separately.                                                                                        | Final PR receipt and read-only GitHub checks.                                                                  |

Keep TanStack ownership, server query and pagination, Customer Assignment and other production modules outside this delta. Hosted checks apply to the final PR HEAD.
