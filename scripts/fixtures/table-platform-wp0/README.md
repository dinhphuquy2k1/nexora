# Table platform feasibility fixture

Run from the repository root with the pinned Node and pnpm versions and
Chromium installed.

```sh
node scripts/fixtures/table-platform-wp0/run.mjs
```

The runner copies the fixture to ignored `artifacts/table-spike/build/`, reads
the Retail registry and native checkbox artifacts from the checkout, and uses
a separate frozen dependency lock. Every engine builds the same statically
prerendered Next route. The route belongs to the isolated fixture and runs only
on loopback. Optional `WP0_PORT` and `CHROME_BIN` select a local port and browser.
Pass `native`, `v8` or `v9` to run only one variant.

The evidence directory contains typecheck and build output, browser stdout,
PNG images, their hashes, decoded and transferred JS bytes for the initial
route, and common geometry receipts. Individual action durations and build
times are observations from the recording machine. Compare engines on a clean
checkout using one browser and the same build settings. The dev run explicitly
checks StrictMode effect replay for each engine. The fixture uses synthetic
accepted pages, masks and controls to exercise the adapters. It leaves
authentication, production DTO integration and mutation workflows to their
existing acceptance suites.
