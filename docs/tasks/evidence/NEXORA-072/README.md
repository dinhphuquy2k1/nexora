# NEXORA-072 — Retail presentation evidence

Date: 2026-11-29. Baseline: 6dbe5364b3ceee967c4701801c2464fcf1c28655.
Branch: fix/retail-display-and-search-controls. Synthetic presentation only;
no provider/customer data or live-runtime acceptance is claimed.

## Baseline and meaningful RED

Actual production Next build, direct and client navigation, synthetic loopback API.
See [baseline measurements](baseline-measurements.json) for actual compiled selector,
computed padding, geometry, hover and preset measurements. Normal route loading did
not reproduce overlap: Retail/Customer9px, Picker5px including the native1px border.
Reinserting actual shared CSS after feature CSS produced Retail−15px, Picker−11px,
Customer−15px. Baseline index was static; sticky tracking stayed white while the
settled pointer-hover row was rgb(241,245,249). Thus the confirmed causes are equal
specificity/source-order padding, absent index sticky and independent tracking fill.

Commands and outcomes retained from the test-first phase:

| Command                                                                                      | Outcome         | Meaning                                                           |
| -------------------------------------------------------------------------------------------- | --------------- | ----------------------------------------------------------------- |
| node --test apps/web/test/retail-shipment-model.test.mjs (new matrix, before implementation) | 8 PASS / 3 FAIL | Existing exact/default passed; integer matrix/row contexts failed |
| node --test /tmp/nexora072-browser-red.test.mjs (measured baseline JSON)                     | 0 PASS / 5 FAIL | Three late-CSS gaps, static index, unsynchronized settled hover   |
| Targeted numeric/Search tests after implementation                                           | 14 PASS         | Exact/integer lexical/ref/native contracts                        |
| Related feature/control tests                                                                | 75 PASS         | Query/clear/migration and types                                   |
| node --test apps/web/test/retail-sticky-contract.test.mjs                                    | 2 PASS          | Header/body/skeleton optional-index parity                        |
| Full @nexora/ui test                                                                         | PASS            | Existing plus SearchInput tests                                   |
| Full @nexora/web test                                                                        | 412 PASS        | Includes existing regression coverage                             |

Setup failures are not RED: relocated Next output module resolution, temporary
inspector selector/callback assumptions, CSSOM self-rule traversal, synthetic HTTP
detail envelope, detail VND spacing and old loading left0 oracle. They are preserved
in the active task. Numeric fixtures are synthetic SDK-shaped DTOs; unsafe strings
never pass through Number in production. Independent browser reference expectations
do not import the production formatter.

## Measured implementation decisions

All observed overflowing Basic/All/Default configurations and shell/sidebar states
keep index40px, tracking adjacent. Basic wide no-overflow index expands naturally
(50px/43.015625px in production); no observer/listener is needed. Hidden index means
tracking offset0. Widths/order/presets remain unchanged. Standard/compact gap becomes
8/4px in both stylesheet orders, including icon24px override and exact inline restore.
Fractional synthetic source2.999kg displays2kg in list/mobile and2.999kg in detail;
1250.99CNY/kg and25000.50VND retain their exact detail fractions and currency/unit.

## Local limitations and review

Pinned Node24.19.0/pnpm10.34.6. Root disk57MiB; owned temporary output/profiles use
/dev/shm. Canonical local Docker quality NOT RUN (tooling images absent; no owner
images/volumes removed). Local production inspection uses synthetic loopback API,
not genuine auth/live evidence. Hosted canonical Foundation is required. Independent
read-only delivery_review found no concrete P1/P2/P3 in implementation/test code;
delivery readiness depends on final checks and exact-source hosted receipts.

## Final local outcome

pnpm quality exit0 covers format/lint/preflight/docs, all workspace typechecks,
script/workspace tests, contracts reproducibility and build. Explicit UI40/Web412,
Retail actual-production plus full isolated fixture browser, pager16captures and
three fixture builds PASS. [Local browser manifest](local-browser-summary.json)
records working-tree capture hashes; representative picker, horizontal-scroll and
mobile detail images were opened for visual inspection. No pixel-perfect claim.
Owned API/Web processes terminated and original ignored .next restored. The only
quality warning was Turbo declining a cache archive through the temporary external
Next output symlink; it did not fail a check. Local Docker limitation remains above.
Final source/run/job/actual merge receipts belong to the PR description after hosted
execution; this pre-push record cannot claim its own future source SHA as tested.
