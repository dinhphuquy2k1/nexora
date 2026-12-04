# NEXORA-077 — Retail visual acceptance remediation

Task ID: NEXORA-077
Classification: SIGNIFICANT
Plan revision: rev-2026-12-04-retail-customer-column-v3
Reviewed baseline: 7179c548faa2407c3ab8fdd533830ce62646cd7d

## Scope and reuse

| Finding | Cause                                                                                           | Decision and risk                                                                                                                   | Verification                                                  |
| ------- | ----------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| F01     | Existing checks sampled geometry without validating content edges or per-cell computed dividers | Extend the existing Retail CDP fixture and native inputs. Keep the preceding geometry checks.                                       | Desktop, mobile, skeleton, sticky scrolling, focus, clipboard |
| F02     | Historical v2 describes a header override removed in runtime                                    | Keep shared ListTable typography at 12px with 8px × 12px padding and normal letter spacing.                                         | Computed headers, text containment and screenshots            |
| F03     | Desktop target size is inherited by the mobile card                                             | Apply 36px to Customer icon targets in mobile context and retain 14px icons.                                                        | Mobile target spacing and interaction                         |
| F04     | The existing skeleton centers every placeholder                                                 | Reuse column alignment classes in the existing renderer.                                                                            | Main and secondary placeholder geometry                       |
| F05     | Feature-local mixing duplicates on-dark border roles                                            | Use the two existing semantic border tokens. Retain intentional palette values for tracking and compact actions.                    | Computed border widths and values                             |
| F06     | Tracking width subtracts a magic number tied to copy                                            | Use natural flex shrinking. Keep the 150px column.                                                                                  | Short, long and very long codes with adjacent copy            |
| F07     | Eye and copy duplicate neutral native control layout                                            | Group their common declarations inside the Retail stylesheet. Keep Customer-specific disabled and mobile geometry in its component. | Focus, hover and sizing checks                                |
| F08     | Clipboard errors and stale completion have no feedback boundary                                 | Follow Carrier's accessible inline status pattern and fence requests plus timers in the existing local component.                   | Deterministic write, denial, unavailable and pending cases    |
| F09     | Verified v2 receipts are missing from the canonical evidence record                             | Pin the historical checkout and add a local checkpoint. Record final hosted receipts in PR #77.                                     | Docs, preflight and native hosted metadata                    |

The supplied ZIP digest for v2 is e5c253fecd9ee0d9a97b6572d80cd9e704b226182f0466e8acaba3cb78369fe.
Only the earlier ZIP is locally available. Use verified source measurements and matched baseline/final captures, and leave direct source acceptance open.

The Customer read contract, Shipment behavior, shared UI, authentication, database and provider boundaries stay as recorded in v2. This plan adds no business command, global token or shared control variant.

### Header containment

The reviewed 110px destination receipt and dispatch columns contain 103.48px
and 101.80px labels. The reviewed 105px weight column contains a 95.13px
label. Chromium measured all three extending beyond their cell edge under the
shared padding. Use 132px, 130px and 125px respectively to retain full names,
the shared header and its single-line height. Keep both approved Customer and
tracking widths. Validate actual labels and sticky offsets.
