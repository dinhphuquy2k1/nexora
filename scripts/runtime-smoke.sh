#!/bin/sh
set -eu
umask 077
cd "$(dirname "$0")/.."
compose(){
 if [ -n "${NEXORA_COMPOSE_OVERRIDE:-}" ]; then
  docker compose -p "$project" -f compose.yml -f "$NEXORA_COMPOSE_OVERRIDE" "$@"
 else
  docker compose -p "$project" -f compose.yml "$@"
 fi
}
# Give this script a unique disposable project and retain its volumes.
project="nexora-smoke-$(node -e 'process.stdout.write(require("node:crypto").randomBytes(12).toString("hex"))')"
export SYNC_ENABLED=false UNISHIP_LIVE_AUTHORIZED=false
export CARRIER_KEYRING_JSON= CARRIER_ACTIVE_KEY_VERSION= UNISHIP_API_URL= UNISHIP_ACTIVATION_POLICY_JSON= UNISHIP_RECONCILIATION_POLICY_JSON=
export COMPOSE_PROJECT_NAME="$project"
# Test-only independent keys for this disposable project, never production defaults.
IDENTITY_KEYRING_JSON=$(node -e 'console.log(JSON.stringify({1:require("node:crypto").randomBytes(32).toString("base64")}))')
export IDENTITY_KEYRING_JSON IDENTITY_ACTIVE_KEY_VERSION=1
# Check the effective model before registering destructive teardown. Pass the
# configurations privately; Compose interpolation can include credentials.
validate_model() {
 node --input-type=module -e '
 import assert from "node:assert/strict";
 import { execFileSync } from "node:child_process";
 import { writeFileSync } from "node:fs";
 const project = process.env.COMPOSE_PROJECT_NAME;
 const docker = (args) => execFileSync("docker", args, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], timeout: 15000 });
 try {
   const contextHost = () => JSON.parse(
     docker(["context", "inspect", docker(["context", "show"]).trim()])
   )[0].Endpoints.docker.Host;
   const dockerHost = process.env.DOCKER_CONTEXT ? contextHost() : process.env.DOCKER_HOST || contextHost();
   assert.match(dockerHost, /^unix:\/\//);
   const base = ["compose", "-p", project, "-f", "compose.yml"];
   const override = process.env.NEXORA_COMPOSE_OVERRIDE;
   const config = [...base, ...(override ? ["-f", override] : [])];
   const args = ["config", "--format", "json"];
   const canonical = JSON.parse(docker([...base, ...args]));
   const effective = JSON.parse(docker([...config, ...args]));
   const buildOverride = { services: {}, secrets: {} };
   for (const [name, service] of Object.entries(effective.services)) {
     assert.ok(canonical.services[name]);
     const build = service.build;
     if (build?.secrets) {
       for (const entry of build.secrets) assert.ok(effective.secrets?.[entry.source]?.file === "/etc/ssl/certs/ca-certificates.crt");
       buildOverride.services[name] = { build: { secrets: build.secrets } };
       delete build.secrets;
     }
   }
   for (const [name, secret] of Object.entries(effective.secrets ?? {})) {
     assert.equal(secret.file, "/etc/ssl/certs/ca-certificates.crt");
     assert.equal(secret.external, undefined);
     buildOverride.secrets[name] = { file: secret.file };
   }
   delete effective.secrets;
   assert.deepEqual(effective, canonical);
   const [port, ...others] = effective.services.web.ports;
   assert.equal(others.length, 0);
   assert.equal(port.host_ip, "127.0.0.1");
   assert.equal(port.target, 3000);
   assert.match(String(port.published), /^[1-9][0-9]{0,4}$/);
   const volumes = docker(["volume", "ls", "--format", "{{.Name}}"]).trim().split("\n");
   for (const [key, volume] of Object.entries(effective.volumes)) {
     assert.equal(volume.name, project + "_" + key);
     assert.ok(!volume.external && !volume.driver_opts);
     assert.ok(!volumes.includes(volume.name));
   }
   for (const [resource, command] of [["ps", ["-aq"]], ["network", ["ls", "-q"]], ["volume", ["ls", "-q"]]]) {
     assert.equal(docker([resource, ...command, "--filter", "label=com.docker.compose.project=" + project]).trim(), "");
   }
   assert.ok(!docker(["network", "ls", "--format", "{{.Name}}"]).trim().split("\n").includes(project + "_default"));
   if (override) writeFileSync(process.argv[1], JSON.stringify(buildOverride), { mode: 0o600 });
   console.log("Disposable Compose model and fresh project validated");
 } catch {
   console.error("Unsafe or unavailable disposable Compose model");
   process.exitCode = 1;
 }' "$1"
}
mfa_work=$(mktemp -d)
trap 'rm -rf "$mfa_work"' EXIT
validate_model "$mfa_work/build-override.json"
if [ -n "${NEXORA_COMPOSE_OVERRIDE:-}" ]; then
  # Consume only the privately generated build delta. The caller can edit its file.
  export NEXORA_COMPOSE_OVERRIDE="$mfa_work/build-override.json"
fi
cleanup(){
  status=$?
  trap - EXIT
  # Only the canonical model owns runtime resources. Overrides can add build secrets.
  if [ "$status" -ne 0 ]; then
    docker compose -p "$project" -f compose.yml logs --no-color --tail 60 >&2 || :
  fi
  if docker compose -p "$project" -f compose.yml down --remove-orphans >/dev/null; then
    printf 'Disposable Compose containers stopped, volumes retained (%s)\n' "$project"
  else
    [ "$status" -ne 0 ] || status=1
  fi
  rm -rf "$mfa_work"
  exit "$status"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM HUP
if [ "${NEXORA_SMOKE_NO_BUILD:-0}" = 1 ]; then compose up --no-build -d --wait --wait-timeout 180; else compose up --build -d --wait --wait-timeout 180; fi
web_id=$(compose ps -q web)
api_id=$(compose ps -q api)
postgres_id=$(compose ps -q postgres)
worker_id=$(compose ps -q sync-worker)
published=$(compose port web 3000)
[ "$published" = "${WEB_PORT:-127.0.0.1:3001}" ] || { echo 'Disposable Web port mismatch' >&2; exit 1; }
assignment_context=$(node -e '
 const [project, web, api, postgres, worker, port] = process.argv.slice(1);
 process.stdout.write(JSON.stringify({project, web, api, postgres, worker, baseUrl: "http://" + port}));
' "$project" "$web_id" "$api_id" "$postgres_id" "$worker_id" "$published")
printf '%s' "$assignment_context" | node scripts/browser-login-smoke.mjs --validate-assignment-runtime
node scripts/database-runtime-smoke.mjs
compose exec -T web node -e "fetch('http://127.0.0.1:3000/api/health/ready').then(async r=>{const b=await r.json();if(r.status!==200||!b.checks.database||!b.checks.storage)process.exit(1);console.log('Same-origin readiness PASS')})"
compose exec -T web node -e "fetch('http://127.0.0.1:3000/api/missing',{headers:{authorization:'Bearer sensitive-test-marker'}}).then(async r=>{const b=await r.json();if(r.status!==404||b.code!=='NOT_FOUND'||!b.requestId||b.requestId!==r.headers.get('x-request-id'))process.exit(1);console.log('Proxy error contract PASS')})"
logs=$(compose logs --no-color api)
case "$logs" in *sensitive-test-marker*) echo 'Sensitive header leaked in logs' >&2; exit 1;; esac
compose run --rm --no-deps -T migrate
schema=$(compose exec -T postgres psql -U nexora -d nexora -Atc "SELECT count(*) FROM _prisma_migrations WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL; SELECT count(*) FROM stored_files;")
[ "$schema" = "$(printf '21\n0')" ] || { echo 'Migrated schema assertion failed' >&2; exit 1; }
compose exec -T api node -e "if(process.getuid()===0)process.exit(1)"
compose exec -T web node -e "if(process.getuid()===0)process.exit(1)"

# Fresh installation must execute the packaged CLI, never direct account inserts.
printf '%s' 'SmokeTestPass123!' | compose exec -T api sh /scripts/api-entrypoint.sh node dist/cli/user-create.js --username smoke_user --password-stdin
# Duplicate usernames are a real CLI failure, with no sensitive driver diagnostics.
if printf '%s' 'SmokeTestPass123!' | compose exec -T api sh /scripts/api-entrypoint.sh node dist/cli/user-create.js --username smoke_user --password-stdin; then
 echo 'Duplicate account incorrectly provisioned' >&2; exit 1
fi
printf '%s' 'BrowserTestPass123!' | compose exec -T api sh /scripts/api-entrypoint.sh node dist/cli/user-create.js --username browser_user --password-stdin
python3 scripts/provisioning-tty-smoke.py
# Preserve the old one-step smoke as an OPERATOR regression, provisioned via CLI.
compose exec -T postgres psql -U nexora -d nexora -v ON_ERROR_STOP=1 -c "UPDATE users SET role='OPERATOR' WHERE username='smoke_user';" >/dev/null
python3 scripts/mfa-enrollment-tty-smoke.py "$mfa_work/fixture.json"
node scripts/auth-runtime-smoke.mjs
# Drive the actual form through the browser-facing host port, with browser-generated Origin.
browser_input=$(node - "$mfa_work/fixture.json" "$assignment_context" <<'JS'
const fs = require("node:fs");
const fixture = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
const assignmentE2E = JSON.parse(process.argv[3]);
process.stdout.write(JSON.stringify({...fixture, baseUrl: assignmentE2E.baseUrl, assignmentE2E}));
JS
)
printf '%s' "$browser_input" | node scripts/browser-login-smoke.mjs --require-assignment-runtime

compose stop postgres
compose exec -T web node -e "Promise.all(['/live','/ready'].map(p=>fetch('http://127.0.0.1:3000/api/health'+p))).then(async ([l,r])=>{if(l.status!==200||r.status!==503||(await r.json()).checks.database!==false)process.exit(1);console.log('DB outage/live separation PASS')})"
compose start postgres
compose up -d --wait --wait-timeout 180
ports=$(compose ps --format json)
case "$ports" in *'"PublishedPort":4000'*|*'"PublishedPort":5432'*) echo 'Internal port exposed' >&2; exit 1;; esac
echo 'Runtime smoke PASS'
