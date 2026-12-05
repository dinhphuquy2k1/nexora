# NEXORA-079 — Task 06 final verification (v13)

Task ID: NEXORA-079
Classification: SIGNIFICANT
Plan revision: rev-2026-12-05-searchable-combobox-v13
Reviewed baseline: 9d9468b070f2b233ee66b5b14180d85f03623000

Follow [v12](./NEXORA-079-rev-2026-12-05-searchable-combobox-v12.md) and the consumer lifecycle in v11.

| Finding             | Reuse decision                                                                                                                                                                                  | Evidence                                                                                                            |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| F01 hydration       | Share the component and synthetic data between the current Webpack browser bundle and an optional Node target. Use the same CSS module local identifiers.                                       | Inspect hashed Node artifacts before hydration, retain input identity and assert hydration commit and interactions. |
| F02–F04 coordinator | Use RichComboboxHarness, existing request and commit logs, and test-controlled completion in its inflight map. Exercise initial open, retry, filter races and actual unmount under Strict Mode. | Assert request identities, stale discard, latest owner, exposed props and cleanup.                                  |
| F05 portal          | Use the mutation insertion parent and expected host.                                                                                                                                            | Negative moved-node control and positive direct dialog control.                                                     |
| F06–F10 delivery    | Extend current Docker builder invocation, remove unused flag, validate generated evidence before emitting the browser PASS marker, and report only tests executed by each owner.                | Local gates, exact hosted revision receipt, and manual accessibility status.                                        |

The initially open Strict Mode test reproduced a lost request owner during effect replay. Establish the fixture lifetime in a layout effect before its request coordinator and reset the active flag on lifetime cleanup. Preserve the hydration tree shape when Strict Mode wraps it. Use the existing popup action fixture control to trigger external state changes after the CDP focus assertion, as the previous timer could fire first. The existing Task 05 browser race also reproduced late CDP input reversing response order under load. Hold and release slow requests explicitly in those two race cases while preserving the default timer and debounce behavior. Keep production Combobox, Overlay and CSS contracts frozen. Final review and merge remain separate.

Documentation Impact: REQUIRED

Update testing commands, task evidence and the design binding.
