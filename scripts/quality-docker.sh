#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
compose(){
 if [ -n "${NEXORA_COMPOSE_OVERRIDE:-}" ]; then
  docker compose -f compose.yml -f compose.dev.yml -f "$NEXORA_COMPOSE_OVERRIDE" "$@"
 else
  docker compose -f compose.yml -f compose.dev.yml "$@"
 fi
}
if [ "${NEXORA_QUALITY_NO_BUILD:-0}" = 1 ]; then
 compose up --no-build -d --wait --wait-timeout 180
else
 compose up --build -d --wait --wait-timeout 180
fi
node scripts/database-runtime-smoke.mjs --development
# Stop watchers before writing their shared dist/.next output volumes.
restart(){ compose start api web sync-worker >/dev/null; }
trap restart EXIT HUP INT TERM
compose stop api web sync-worker
# run invokes mapped-user entrypoint; exec bypasses that mapping.
compose run --rm --no-deps -T quality sh -c 'NODE_ENV=production API_INTERNAL_URL=http://api:4000 node scripts/ci-quality.mjs && NODE_ENV=test node scripts/ci-run.mjs integration pnpm test:integration && node scripts/ci-run.mjs migrations pnpm --filter @nexora/database test:migrations && node scripts/ci-run.mjs retail-fixture node scripts/build-retail-fixture.mjs && node scripts/ci-run.mjs carrier-fixture node scripts/build-retail-fixture.mjs artifacts/carrier-fixture apps/web/test/fixtures/carrier-entry.tsx && node scripts/ci-run.mjs pager-fixture node scripts/build-retail-fixture.mjs artifacts/pager-filter-fixture apps/web/test/fixtures/pager-filter-entry.tsx && node scripts/ci-run.mjs combobox-fixture node scripts/build-retail-fixture.mjs artifacts/searchable-combobox-fixture apps/web/test/fixtures/searchable-combobox-entry.tsx apps/web/test/fixtures/searchable-combobox-ssr-entry.tsx'
node scripts/provision-cluster-smoke.mjs
node scripts/dev-cleanup-smoke.mjs
