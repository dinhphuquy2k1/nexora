# NEXORA-077 — Shared Button presentations for Retail

Task ID: NEXORA-077
Classification: SIGNIFICANT
Plan revision: rev-2026-12-04-shared-button-presentations-v4
Reviewed baseline: 3b9e4fdef1543c6eb3158256a23797c22fbf2ec3
Documentation Impact: REQUIRED

The submitted review references `7179c54`. The branch already includes the v3
geometry, skeleton, clipboard and visual verification work. Start from its
current green HEAD and retain the evidenced contract.

| Component                       | Existing owner                                       | Selected reuse                                                                         | Rationale and risk                                                                           | Verification                           |
| ------------------------------- | ---------------------------------------------------- | -------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- | -------------------------------------- |
| Button and native props         | Controls.tsx and React native props                  | Extend the current Button with a closed discriminated union. Render one native button. | Preserve refs, keyboard, attribute filtering and standard form semantics.                    | Type and rendered markup tests         |
| ControlSize and buttonClassName | Controls.tsx                                         | Preserve the three standard sizes and the Link helper.                                 | Existing standard consumers and Link styling stay compatible.                                | Existing control and browser suites    |
| Inline and compact              | Controls.module.css and public Web tokens            | Shared dense reset, inline accent tones, compact target and icon sizes.                | Preserve 20px Copy, 24px desktop and 36px touch targets, visible focus, and existing colors. | Native geometry and token override     |
| CopyButton                      | RetailPackageTable                                   | Reuse its existing request fence and timer. Migrate visual control only.               | Preserve error, success and cancellation behavior.                                           | Existing deterministic clipboard cases |
| CustomerCell and menu anchor    | Retail feature                                       | Migrate assignment, Pencil and MoreHorizontal. Use compact touch in mobile context.    | Preserve accessible names and the native anchor, disabled behavior and customer UUID links.  | Desktop and mobile Retail suite        |
| Eye and tracking                | RetailPackageTable                                   | Compact Eye and inline tracking. Keep layout and text truncation feature-local.        | Preserve adjacency, density and native detail activation.                                    | Sticky, focus and tracking geometry    |
| Browser harness                 | Existing Retail CDP and shared pager/filter fixtures | Add shared dense probes within existing fixtures.                                      | Prove runtime tokens and regression across standard controls.                                | Local and native hosted Chromium       |

The new public types distinguish standard, inline and compact props. Dense
presentations accept type button, and compact requires an accessible name.
The normative sizing tokens live in Web tokens.css, with private mappings
in Controls.module.css. Real navigation remains a Link. The existing mobile
Shipment Detail trigger remains outside the six migrated actions.

Scope covers shared Button and six Retail actions. The v3 header, colors,
skeleton and menu behavior remain the measured contract. No API, provider,
database, deployment workflow or general legacy-control migration is included.
