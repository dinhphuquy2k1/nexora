# NEXORA-077 — Final shared Button review remediation

Task ID: NEXORA-077
Classification: SIGNIFICANT
Plan revision: rev-2026-12-04-final-review-v5
Reviewed baseline: 1c798b6d8a91415284343267bf7f377dc26f372e
Documentation Impact: REQUIRED

| Component                   | Existing implementation                                                        | Owner         | Alternatives and selection                                                            | Rationale and risk                                                                                                            | Verification                                                            |
| --------------------------- | ------------------------------------------------------------------------------ | ------------- | ------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| Compact states              | Controls.module.css and Web tokens                                             | Shared UI     | Split hover foreground and background in owner CSS                                    | Keep the success glyph semantic during hover                                                                                  | Chromium RED and GREEN against resolved tones                           |
| Names and descriptions      | RetailPackageTable and CustomerCell, existing srOnly and clipboard live region | Retail        | One table-owned description ID via useId, stable Copy name, existing native disabled  | No per-row duplicate IDs, layout or Tab stops. A new visible notice requires visual review.                                   | CDP AX tree for six actions and clipboard lifecycle                     |
| Icon sizes                  | Shared inline and compact SVG token selectors                                  | Shared UI     | Remove six migrated call sites' SVG size props                                        | Tokens remain the authority, including Copy status icons                                                                      | Computed icon sizes and token overrides                                 |
| Dense geometry and touch    | Existing Retail CDP suite and component fixture                                | Web           | Extend existing harnesses with native input and computed geometry                     | Retain mobile native detail, Eye, sticky boundaries and canonical target sizes                                                | Touch in narrow and desktop viewports, constrained flex and clip checks |
| Standard and dense contract | Existing compiler, fixture and native Button                                   | Shared UI     | Extend fixtures and document usage                                                    | Preserve public types and native reset and submit semantics                                                                   | Compiler and native events, reduced-motion emulation                    |
| Fidelity and contrast       | Existing approved visual baseline and Web colors                               | Design System | Measure actual colors and inspect before/after, escalate palette and source decisions | Exact approved ZIP unavailable, other supplied ZIP hashes to 4a24d731bad3cf38a8f072904ba91bdec32b517158fe16bf3c255762a5943d97 | Baseline comparisons and computed contrast receipt                      |

Scope is Web presentation and its existing test harnesses. Design System
owns target-size usage, icon ownership and interaction precedence. The task
record tracks source fidelity, palette decisions and verified evidence.
