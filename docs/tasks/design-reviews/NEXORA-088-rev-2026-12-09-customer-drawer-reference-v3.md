# NEXORA-088 · Customer Create and Edit reference migration

Task ID: NEXORA-088
Classification: SIGNIFICANT
Plan revision: rev-2026-12-09-customer-drawer-reference-v3
Reviewed baseline: 8d16e2b842d3277703098dcabefebf49c7a3895d
Documentation Impact: REQUIRED

## Inherited design and verification

The [v1 design](NEXORA-088-rev-2026-12-09-customer-drawer-reference-v1.md) records the source, reference ZIP hash, field and token contracts, scope, reuse decision and evidence matrix. The [v2 remediation](NEXORA-088-rev-2026-12-09-customer-drawer-reference-v2.md#11-independent-review-remediation-before-code) records the modal action isolation and optional address label correction. These immutable plans continue to apply with the timer correction below.

## Independent review follow-up before code

**P2, notification queue visibility.** The existing Toast renders the first three queue entries. Three persistent Create receipts could indefinitely delay later feedback and later Create links. The approved brief requires a post-confirmation profile link but does not specify a durable receipt. Use Toast's ordinary timeout with its existing hover, focus and document-hidden pause for the Create notice. Preserve its action in the queue while an active modal owns notification rendering. Modal viewport filtering still excludes actions, which prevents navigation during an unsettled write and retains ordinary modal errors. No new timer, queue action, or notification channel. Create and other controls keep their existing owners.

Relative to v1 this supersedes only the choice to persist action toasts. Reuse the active-viewport and timeout implementation. Verification includes Chromium native keyboard link use, temporarily inaccessible action during a subsequent write, corrected label draft after a synthetic structured 400, and exact-source quality and hosted evidence.
