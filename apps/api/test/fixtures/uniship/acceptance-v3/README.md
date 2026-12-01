# Uniship Acceptance V3 Sanitized Derivative Fixture

## Provenance

- **Source**: Owner-supplied main-account response excerpt (`15` captured rows, `total: 303`, `offset: 0`, `rowsPerPage: 15`) provided during `NEXORA-073` (`2026-12-01`). Not fetched live by Nexora; capture timestamp and original request/filter headers were not included in the attachment.
- **Structural Repairs & Synthetic Envelope Scaffolding**: The supplied excerpt began at `"message": "Success",` without an opening `{` or an HTTP/envelope `status` property. `captured-page-15.json` adds `{` and `"status": 200` solely as synthetic test scaffolding for `parseUnishipPage()`; it is **not** a byte-identical raw provider capture.
- **`ShippingInfo` Limitation**: The owner masked `ShippingInfo` before supplying the excerpt; `captured-page-15.json` replaces non-null `ShippingInfo` with `"REDACTED-SHIPPING-INFO"`. Tests must never parse, infer, or assert `ShippingInfo` format, and must not confuse `ShippingMethod` (`"CPN-VietelPost"`) with `ShippingInfo`.

## Redactions & Privacy Transformations

- `ID` → synthetic `910001..910015`
- `TransactionCode` → `"v3-cap-01".."v3-cap-15"`
- `UID`, `StoreUID` → `1000`
- `Username`, `CreatedBy`, `ModifiedBy`, `TranferBy` → `"redacted-user"`
- `StoreOrderID`, `OrderID`, `BigPackageID`, `ExportReceiptID`, `StoreStaffID`, `StoreVNImportID`, `KennelID` → deterministic synthetic integers preserving equality relationships within the page (lookup table not committed)
- `StoreCNNote`, `StoreVNNote` → `""` (empty string)
- `Path` → `null` (remote image URLs removed; never accessed)
- Timestamps (`StoreCNImportDate`, `StoreCNExportDate`, `StoreCNExDate`, `StoreVNImportDate`, `StoreVNExportDate`, `CreatedDate`, `ModifiedDate`, `PaymentDate`) → deterministically shifted by `-30` days while preserving exact `HH:mm:ss.SSS` wall-time-of-day, ordering, intervals, and `StoreCNExportDate === StoreCNExDate` equality.

- Warehouse identifiers and names use synthetic replacements because their original account/public scope could not be verified. The derived warehouse endpoint provides a matching synthetic China store. The negative transfer sentinel and null transfer names were retained.
- The derivative retains shifted timestamp/amount combinations. These transformations reduce identifiability and do not establish full anonymization. Raw numeric tokens belong to the fixture. Derived envelopes serialize parsed values and may normalize their spelling.

## Retained Business Facts & Numeric Fidelity

- Lossless tokenization preserved raw numeric spellings (`0.0`, `1.0`, `23500.0`, `3980.0`, `0.48`, `2147483647.0`), `null` vs `0`, missing properties, `ShippingMethod` (`null` / `"CPN-VietelPost"`), `Status` (`2`×2, `4`×8, `5`×5), `OldStatus` (`null`), and summary counts (`TotalStatusAll: 303`, `TotalStatus2: 2`, `TotalStatus4: 8`, `TotalStatus5: 293`).
- Monetary & milestone coverage across the 15 rows: `13` rows with positive `FeeWeightAmount` and `4` zero-valued VND service charges (`GuaranteeAmountVND`, `CheckFeeVND`, `FragileFeeVND`, `FoamFeeVND`); `2` rows with absent/null charges; `15` `StoreCNImportDate`, `13` `StoreCNExportDate`/`StoreCNExDate` (0 conflicts), `13` `StoreVNImportDate`, `5` `StoreVNExportDate` (`5` rows with all 4 warehouse milestones).
- `captured-page-15.json` SHA-256: `cabb6914ddb460e82d78db3c951c8b500bb4d98e1b6084e34b7154aec76f056e`
