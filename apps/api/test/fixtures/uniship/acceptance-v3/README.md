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

## Retained Business Facts & Numeric Fidelity

- Lossless tokenization preserved raw numeric spellings (`0.0`, `1.0`, `23500.0`, `3980.0`, `0.48`, `2147483647.0`), `null` vs `0`, missing properties, `ChinaStoreID` (`19`), `ShippingMethod` (`null` / `"CPN-VietelPost"`), `Status` (`2`×2, `4`×8, `5`×5), `OldStatus` (`null`), and summary counts (`TotalStatusAll: 303`, `TotalStatus2: 2`, `TotalStatus4: 8`, `TotalStatus5: 293`).
- Monetary & milestone coverage across the 15 rows: `13` rows with positive `FeeWeightAmount` and `4` zero-valued VND service charges (`GuaranteeAmountVND`, `CheckFeeVND`, `FragileFeeVND`, `FoamFeeVND`); `2` rows with absent/null charges; `15` `StoreCNImportDate`, `13` `StoreCNExportDate`/`StoreCNExDate` (0 conflicts), `13` `StoreVNImportDate`, `5` `StoreVNExportDate` (`5` rows with all 4 warehouse milestones).
- `captured-page-15.json` SHA-256: `b1379d50b321f9e864489a1cfd969a0ab423d3e20cd32acde37416ceb97cf9d3`
