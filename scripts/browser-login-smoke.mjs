import { verifyCarrierBrowser } from "./carrier-browser-checks.mjs";
import { verifyAccountMenu } from "./account-menu-browser-checks.mjs";
import { waitForBrowserDevTools } from "./browser-startup-diagnostics.mjs";
import {
  verifyRetailAssignmentE2E,
  verifyRetailBrowser,
} from "./retail-browser-checks.mjs";
import { verifyCustomerBrowser } from "./customer-browser-checks.mjs";
import { verifyM1Visuals } from "./m1-visual-checks.mjs";
import { totp } from "./helpers/totp.mjs";
import { URLSearchParams } from "node:url";
// One dependency-free Chromium DevTools test for the real browser Login form.
// Credentials arrive via stdin, never command-line arguments or diagnostic output.
import { clearTimeout } from "node:timers";
const WebSocket = globalThis.WebSocket;
import { createSmokeChecks } from "./smoke-checks.mjs";
import assert from "node:assert/strict";
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { createHash, randomUUID } from "node:crypto";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { isUuid } from "../packages/shared/src/validation/uuid.ts";

const checks = createSmokeChecks(console.error, "BROWSER_LOGIN_SMOKE_FAILED");
let input = "";
for await (const chunk of process.stdin) input += chunk;
function docker(args) {
  return execFileSync("docker", args, {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
    timeout: 15_000,
  }).trim();
}

async function validateAssignmentRuntime(context, baseUrl) {
  let validation = "invocation";
  try {
    assert.match(context.project, /^nexora-smoke-[0-9a-f]{24}$/);
    assert.equal(context.project, process.env.COMPOSE_PROJECT_NAME);
    assert.equal(context.baseUrl, baseUrl);
    assert.match(baseUrl, /^http:\/\/127\.0\.0\.1:[1-9][0-9]{0,4}$/);
    validation = "local Docker endpoint";
    const contextHost = () =>
      JSON.parse(docker(["context", "inspect", docker(["context", "show"])]))[0]
        .Endpoints.docker.Host;
    const dockerHost = process.env.DOCKER_CONTEXT
      ? contextHost()
      : process.env.DOCKER_HOST || contextHost();
    assert.match(dockerHost, /^unix:\/\//);
    const expectedMounts = {
      web: {},
      api: {
        "/runtime-config": ["runtime_credentials", false],
        "/data/uploads": ["uploads", true],
      },
      postgres: {
        "/config": ["credentials", false],
        "/var/lib/postgresql/data": ["postgres", true],
      },
      "sync-worker": { "/sync-config": ["sync_credentials", false] },
    };
    for (const [service, id] of Object.entries({
      web: context.web,
      api: context.api,
      postgres: context.postgres,
      "sync-worker": context.worker,
    })) {
      validation = `${service} identity, network and storage`;
      assert.match(id, /^[a-f0-9]{64}$/);
      const [c] = JSON.parse(docker(["inspect", "--type", "container", id]));
      assert.equal(c.Id, id);
      assert.equal(
        c.Config.Labels["com.docker.compose.project"],
        context.project,
      );
      assert.equal(c.Config.Labels["com.docker.compose.service"], service);
      assert.equal(c.State.Running, true);
      const network = context.project + "_default";
      assert.deepEqual(Object.keys(c.NetworkSettings.Networks), [network]);
      const [ownedNetwork] = JSON.parse(
        docker(["network", "inspect", network]),
      );
      assert.equal(
        ownedNetwork.Labels["com.docker.compose.project"],
        context.project,
      );
      assert.equal(
        c.Mounts.length,
        Object.keys(expectedMounts[service]).length,
      );
      for (const mount of c.Mounts) {
        const [name, writable] = expectedMounts[service][mount.Destination];
        assert.equal(mount.Type, "volume");
        assert.equal(mount.RW, writable);
        assert.equal(mount.Name, context.project + "_" + name);
        const [volume] = JSON.parse(docker(["volume", "inspect", mount.Name]));
        assert.equal(
          volume.Labels["com.docker.compose.project"],
          context.project,
        );
        assert.equal(volume.Labels["com.docker.compose.volume"], name);
        assert.equal(volume.Driver, "local");
        assert.ok(!volume.Options || !Object.keys(volume.Options).length);
      }
      validation = `${service} endpoint and synchronization settings`;
      if (service === "web") {
        assert.ok(c.Config.Env.includes("API_INTERNAL_URL=http://api:4000"));
        assert.deepEqual(c.NetworkSettings.Ports["3000/tcp"], [
          {
            HostIp: "127.0.0.1",
            HostPort: new URL(baseUrl).port,
          },
        ]);
      } else {
        assert.ok(
          Object.values(c.NetworkSettings.Ports).every((ports) => !ports),
        );
      }
      if (service === "api" || service === "sync-worker") {
        assert.ok(c.Config.Env.includes("SYNC_ENABLED=false"));
        assert.ok(c.Config.Env.includes("UNISHIP_LIVE_AUTHORIZED=false"));
        assert.ok(
          !c.Config.Env.some((entry) =>
            /^(?:CARRIER_KEYRING_JSON|CARRIER_ACTIVE_KEY_VERSION|UNISHIP_API_URL|UNISHIP_ACTIVATION_POLICY_JSON|UNISHIP_RECONCILIATION_POLICY_JSON)=.+/.test(
              entry,
            ),
          ),
        );
        assert.equal(
          docker([
            "exec",
            id,
            "node",
            "-e",
            "const env=require('node:fs').readFileSync('/proc/1/environ','utf8').split('\\0');const url=new URL(env.find(x=>x.startsWith('DATABASE_URL=')).slice(13));if(url.username!==process.argv[1]||url.hostname!=='postgres'||url.port!=='5432'||url.pathname!=='/nexora')process.exit(1);console.log('project database')",
            service === "api" ? "nexora_app" : "nexora_sync",
          ]),
          "project database",
        );
      }
    }
    // The earlier auth smoke deliberately restarts API and PostgreSQL. The
    // endpoint can respond before Docker promotes each existing container to healthy.
    validation = "container readiness after restart";
    const ids = [context.web, context.api, context.postgres, context.worker];
    const deadline = Date.now() + 30_000;
    let healthy;
    do {
      const states = docker([
        "inspect",
        "--type",
        "container",
        "--format",
        "{{.State.Running}} {{.State.Health.Status}}",
        ...ids,
      ]).split("\n");
      assert.equal(states.length, ids.length);
      assert.ok(states.every((state) => state.startsWith("true ")));
      healthy = states.every((state) => state === "true healthy");
      if (!healthy) await delay(500);
    } while (!healthy && Date.now() < deadline);
    assert.ok(healthy);
    validation = "same-origin Web and database readiness";
    const ready = await fetch(baseUrl + "/api/health/ready", {
      redirect: "error",
      signal: AbortSignal.timeout(5000),
    });
    assert.equal(ready.status, 200);
    assert.equal((await ready.json()).checks.database, true);
    console.log(
      "Disposable storage, containers, loopback and PostgreSQL validated; SYNC_ENABLED=false UNISHIP_LIVE_AUTHORIZED=false",
    );
  } catch {
    throw Error(
      `Disposable assignment runtime ownership validation failed (${validation})`,
    );
  }
}

const payload = JSON.parse(input);
if (process.argv.includes("--validate-assignment-runtime")) {
  await validateAssignmentRuntime(payload, payload.baseUrl);
  process.exit(0);
}
const {
  baseUrl,
  username,
  password,
  mfaSetupKey,
  recoveryCodes,
  assignmentE2E,
} = payload;
assert.equal(
  Boolean(assignmentE2E),
  process.argv.includes("--require-assignment-runtime"),
  "The assignment phase requires explicit disposable runtime opt-in and context",
);
if (assignmentE2E) await validateAssignmentRuntime(assignmentE2E, baseUrl);
checks.step("BROWSER_BINARY");
const executable =
  process.env.CHROME_BIN ||
  ["google-chrome", "chromium", "chromium-browser"].find(
    (name) => spawnSync(name, ["--version"], { stdio: "ignore" }).status === 0,
  );
if (!executable) {
  checks.failure(
    new Error(
      "Chromium/Chrome is required for actual Login form verification.",
    ),
  );
  process.exit(1);
}
const profile = await mkdtemp(join(tmpdir(), "nexora-browser-"));
const child = spawn(
  executable,
  [
    "--headless=new",
    "--no-sandbox",
    "--disable-dev-shm-usage",
    "--no-first-run",
    "--remote-debugging-port=0",
    `--user-data-dir=${profile}`,
    "about:blank",
  ],
  { stdio: ["ignore", "ignore", "pipe"] },
);
let startupStderr = "";
let collectingStartup = true;
child.stderr.on("data", (chunk) => {
  if (collectingStartup)
    startupStderr = (startupStderr + chunk.toString("utf8")).slice(-16384);
});
const exited = new Promise((resolve) => {
  child.once("exit", resolve);
  child.once("error", resolve);
});
let socket;
let restartMfaSession;
const compose = [
  "compose",
  "-f",
  "compose.yml",
  ...(process.env.NEXORA_COMPOSE_OVERRIDE
    ? ["-f", process.env.NEXORA_COMPOSE_OVERRIDE]
    : []),
];
const sql = (command, postgresId) => {
  const target = postgresId
    ? ["exec", postgresId]
    : [...compose, "exec", "-T", "postgres"];
  const result = spawnSync(
    "docker",
    [
      ...target,
      "psql",
      "-XAtq",
      "-U",
      "nexora",
      "-d",
      "nexora",
      "-v",
      "ON_ERROR_STOP=1",
      "-c",
      command,
    ],
    { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], timeout: 15_000 },
  );
  if (result.status !== 0)
    throw Error(
      `Disposable PostgreSQL command failed (${result.error?.code ?? result.status})`,
    );
  return result.stdout.trim();
};
const assignmentGrants = `SELECT
  has_column_privilege('nexora_app', 'public.shipments', 'customer_id', 'UPDATE'),
  has_column_privilege('nexora_app', 'public.shipments', 'updated_by_user_id', 'UPDATE'),
  has_column_privilege('nexora_app', 'public.shipments', 'updated_at', 'UPDATE'),
  has_table_privilege('nexora_app', 'public.shipments', 'UPDATE'),
  has_column_privilege('nexora_sync', 'public.shipments', 'customer_id', 'UPDATE'),
  has_column_privilege('nexora_sync', 'public.shipments', 'updated_by_user_id', 'UPDATE')`;
const restrictedAssignmentGrants = "t|t|t|f|f|f";

async function assignmentHealth(baseUrl, ready) {
  for (const [path, expected] of [
    ["live", true],
    ["ready", ready],
  ]) {
    const response = await fetch(baseUrl + "/api/health/" + path, {
      signal: AbortSignal.timeout(5000),
    });
    assert.equal(response.status, expected ? 200 : 503);
    const body = await response.json();
    assert.deepEqual(
      body,
      path === "live"
        ? { status: "ok" }
        : {
            status: ready ? "ok" : "unavailable",
            checks: { database: ready, storage: true },
            ...(!ready && {
              code: "NOT_READY",
              message: "Dịch vụ chưa sẵn sàng",
              requestId: response.headers.get("x-request-id"),
            }),
          },
    );
  }
}

function assignmentService(service) {
  const id = docker([...compose, "ps", "-aq", service]);
  assert.match(id, /^[a-f0-9]{64}$/);
  return JSON.parse(docker(["inspect", id]))[0];
}

async function verifyAssignmentUpgrade({ context, db, snapshot, before }) {
  // The release images are already built by the enclosing smoke. Reuse them,
  // keeping the same project, environment and mounts for a retained startup.
  const run = (args, timeout = 30_000) => {
    const result = spawnSync("docker", [...compose, ...args], {
      stdio: "ignore",
      timeout,
    });
    assert.equal(result.status, 0, "Disposable Compose " + args[0]);
  };
  const services = [
    "postgres",
    "migrate",
    "db-runtime",
    "api",
    "web",
    "sync-worker",
  ];
  const inventory = () =>
    Object.fromEntries(services.map((name) => [name, assignmentService(name)]));
  const initial = inventory();
  const provenance = (state) =>
    Object.fromEntries(services.map((name) => [name, state[name].Image]));
  const earlier = (first, later) =>
    assert.ok(
      Date.parse(first) <= Date.parse(later),
      "Canonical retained startup order",
    );
  const verify = async (state) => {
    const migration = state.migrate.State;
    const runtime = state["db-runtime"].State;
    assert.equal(migration.ExitCode, 0);
    assert.equal(runtime.ExitCode, 0);
    assert.ok(
      Date.parse(migration.FinishedAt) >
        Date.parse(initial.migrate.State.FinishedAt),
    );
    earlier(migration.FinishedAt, runtime.StartedAt);
    earlier(runtime.FinishedAt, state.api.State.StartedAt);
    earlier(runtime.FinishedAt, state["sync-worker"].State.StartedAt);
    earlier(state.api.State.StartedAt, state.web.State.StartedAt);
    assert.equal(state.migrate.Image, state["db-runtime"].Image);
    assert.equal(state.api.Image, state["sync-worker"].Image);
    assert.deepEqual(provenance(state), provenance(initial));
    assert.equal(state.postgres.Id, context.postgres);
    const mountsByDestination = (postgres) =>
      Object.fromEntries(
        postgres.Mounts.map((mount) => [mount.Destination, mount]),
      );
    assert.equal(state.postgres.Mounts.length, initial.postgres.Mounts.length);
    assert.deepEqual(
      mountsByDestination(state.postgres),
      mountsByDestination(initial.postgres),
    );
    assert.equal(db(assignmentGrants), restrictedAssignmentGrants);
    // Compare credential fingerprints and private fixture state only in memory.
    assert.ok(
      snapshot() === before,
      "Existing custody and fixture rows must be preserved",
    );
    await assignmentHealth(context.baseUrl, true);
  };
  const start = () => {
    run(["stop", "web", "api", "sync-worker"]);
    run(["up", "--no-build", "-d", "--wait", "--wait-timeout", "180"], 190_000);
    return inventory();
  };

  const restored = start();
  await verify(restored);
  const repeated = start();
  await verify(repeated);
  for (const name of ["migrate", "db-runtime"]) {
    assert.ok(
      Date.parse(repeated[name].State.FinishedAt) >
        Date.parse(restored[name].State.FinishedAt),
    );
  }
  const [postgresVersion, migrationCount, latestMigration] = db(`SELECT
    current_setting('server_version'),
    count(*),
    max(migration_name)
    FROM _prisma_migrations WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL`).split(
    "|",
  );
  const evidence = {
    project: context.project,
    profile: "canonical",
    imageIds: provenance(repeated),
    postgresVersion,
    migrationCount: Number(migrationCount),
    latestMigration,
    runtimeRole: "nexora_app",
    startupOrder: true,
    samePostgresAndVolumes: true,
    credentialsAndRowsPreserved: true,
    repeated: true,
  };
  console.log(
    "RETAIL_ASSIGNMENT_RETAINED_UPGRADE_PASS",
    JSON.stringify(evidence),
  );
  return evidence;
}

try {
  checks.step("BROWSER_LAUNCH");
  let wsUrl;
  try {
    ({ wsUrl } = await waitForBrowserDevTools({
      profileDir: profile,
      child,
      timeoutMs: 20000,
      pollIntervalMs: 100,
      targetsPath: "/json/list",
      getStartupStderr: () => startupStderr,
      onDiagnostic: (diagnostic) =>
        console.error("BROWSER_STARTUP_DIAGNOSTIC", JSON.stringify(diagnostic)),
    }));
  } finally {
    collectingStartup = false;
    startupStderr = "";
  }
  checks.step("CDP_CONNECTION");
  socket = new WebSocket(wsUrl);
  await new Promise((resolve, reject) => {
    socket.addEventListener("open", resolve, { once: true });
    socket.addEventListener("error", reject, { once: true });
  });
  let id = 0;
  const pending = new Map();
  let setupSecret;
  let setupStatus;
  let leakedSetupSecret = false;
  let pausedMfa;
  let mfaStatus;
  let cancelStatus;
  const cookieRequests = new Map(),
    requestUrls = new Map();
  let loginStatus;
  let loginUrl;
  let hydrationMismatchCount = 0;
  socket.addEventListener("message", (event) => {
    const message = JSON.parse(event.data);
    if (
      message.method === "Runtime.consoleAPICalled" &&
      message.params.type === "error"
    ) {
      const text = message.params.args
        .map((arg) => arg.value ?? arg.description ?? "")
        .filter((value) => typeof value === "string")
        .join(" ");
      if (
        /A tree hydrated but some attributes|Hydration failed because|server rendered HTML didn.t match|Text content does not match server-rendered HTML/i.test(
          text,
        )
      )
        hydrationMismatchCount++;
    }
    if (message.id) {
      const operation = pending.get(message.id);
      if (operation) {
        pending.delete(message.id);
        if (message.error) {
          const invalidInterceptionId = /^Invalid InterceptionId\.?$/.test(
            message.error.message,
          );
          operation.reject(
            new Error(
              invalidInterceptionId
                ? "Invalid InterceptionId"
                : "Browser command failed",
            ),
          );
        } else operation.resolve(message.result);
      }
    }
    if (message.method === "Network.requestWillBeSentExtraInfo") {
      const header =
        Object.entries(message.params.headers).find(
          ([key]) => key.toLowerCase() === "cookie",
        )?.[1] ?? "";
      cookieRequests.set(message.params.requestId, {
        pending: String(header).includes("nexora_mfa_token="),
        session: String(header).includes("nexora_session="),
      });
    }
    if (message.method === "Fetch.requestPaused")
      pausedMfa = message.params.requestId;
    if (message.method === "Network.requestWillBeSent") {
      const request = message.params.request;
      requestUrls.set(message.params.requestId, request.url);
      const secrets = [
        setupSecret,
        mfaSetupKey,
        ...(recoveryCodes ?? []),
      ].filter((value) => typeof value === "string" && value.length);
      if (
        secrets.some(
          (secret) =>
            request.url.includes(secret) ||
            Object.entries(request.headers).some(
              ([key, value]) =>
                key.toLowerCase() === "referer" &&
                String(value).includes(secret),
            ),
        )
      )
        leakedSetupSecret = true;
    }

    if (
      message.method === "Network.responseReceived" &&
      message.params.response.url === `${baseUrl}/api/auth/setup-password`
    )
      setupStatus = message.params.response.status;
    if (
      message.method === "Network.responseReceived" &&
      message.params.response.url === `${baseUrl}/api/auth/mfa/verify`
    )
      mfaStatus = message.params.response.status;
    if (
      message.method === "Network.responseReceived" &&
      message.params.response.url === `${baseUrl}/api/auth/mfa/cancel`
    )
      cancelStatus = message.params.response.status;
    if (
      message.method === "Network.responseReceived" &&
      message.params.response.url === `${baseUrl}/api/auth/login`
    ) {
      loginStatus = message.params.response.status;
      loginUrl = message.params.response.url;
    }
  });
  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const current = ++id;
      const timer = setTimeout(() => {
        pending.delete(current);
        reject(new Error("Browser command timeout"));
      }, 15000);
      pending.set(current, {
        resolve(value) {
          clearTimeout(timer);
          resolve(value);
        },
        reject(error) {
          clearTimeout(timer);
          reject(error);
        },
      });
      socket.send(JSON.stringify({ id: current, method, params }));
    });
  const evaluate = async (expression) => {
    const res = await send("Runtime.evaluate", {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (res.exceptionDetails) {
      const desc =
        res.exceptionDetails.exception?.description ||
        res.exceptionDetails.text ||
        "Browser evaluation failed";
      const err = new Error(`Browser evaluation failed: ${desc}`);
      err.code = "PROTOCOL_EXCEPTION";
      throw err;
    }
    return res.result?.value;
  };
  checks.step("LOGIN_PAGE_RENDER");
  await send("Network.enable");
  await send("Runtime.enable");
  await send("Page.bringToFront");
  await send("Page.navigate", { url: `${baseUrl}/login?from=%2Fsettings` });
  let ready = false;
  for (let i = 0; i < 100; i++) {
    ready = await evaluate(
      '!!document.querySelector("input[name=username]") && !!document.querySelector("input[name=password]")',
    );
    if (ready) break;
    await delay(100);
  }
  assert.ok(ready, "Login form did not render");
  checks.step("LOGIN_STANDALONE_LAYOUT");
  const hasShell = await evaluate(
    '!!document.querySelector("header[aria-label=\'Thanh công cụ đầu trang\']") || !!document.querySelector("aside")',
  );
  assert.equal(
    hasShell,
    false,
    "Login page must not render authenticated AppShell",
  );

  await verifyM1Visuals({
    send,
    evaluate,
    phase: "login",
    prefix: mfaSetupKey ? "admin" : "operator",
  });
  checks.step("UNIFIED_LOCAL_FORM");
  assert.equal(
    await evaluate("!!document.querySelector(\"a[href*='mode=admin']\")"),
    false,
  );
  checks.step("UNAUTHENTICATED_WORKSPACE_REDIRECT");
  await send("Page.navigate", { url: `${baseUrl}/settings` });
  let unauthRedirected = false;
  for (let i = 0; i < 100; i++) {
    const curPath = await evaluate("window.location.pathname");
    if (curPath === "/login") {
      unauthRedirected = true;
      break;
    }
    await delay(100);
  }
  assert.ok(
    unauthRedirected,
    "Unauthenticated navigation to /settings must redirect to /login",
  );

  checks.step("ADMIN_MODE_SWITCH_AND_FORM");
  await send("Page.navigate", {
    url: `${baseUrl}/login?from=%2Fsettings`,
  });
  let adminReady = false;
  for (let i = 0; i < 100; i++) {
    adminReady = await evaluate(
      '!!document.querySelector("input[name=username]") && !!document.querySelector("input[name=password]")',
    );
    if (adminReady) break;
    await delay(100);
  }
  assert.ok(adminReady, "Admin login form did not render");
  await delay(500);
  await evaluate('document.querySelector("input[name=username]").focus()');
  await send("Input.insertText", { text: username });
  await evaluate('document.querySelector("input[name=password]").focus()');
  await send("Input.insertText", { text: password });
  let m1OverflowBefore;
  if (process.env.M1_EVIDENCE_DIR && mfaSetupKey) {
    // Controlled real-React unmount race: leave help modal open during the
    // existing real password submit, then MFA replaces the password subtree.
    // No screenshots are taken while credential inputs contain values.
    m1OverflowBefore = await evaluate("document.body.style.overflow");
    await evaluate(
      'Array.from(document.querySelectorAll("button")).find(e=>e.textContent.includes("Quên mật khẩu")).click()',
    );
    let open = false;
    for (let i = 0; i < 100; i++) {
      open = await evaluate(
        '!!document.querySelector("dialog[open]") && document.body.style.overflow==="hidden"',
      );
      if (open) break;
      await delay(100);
    }
    assert.ok(
      open,
      "M1 help modal must be mounted before the unmount regression",
    );
  }
  loginStatus = undefined;
  loginUrl = undefined;
  await evaluate('document.querySelector("button[type=submit]").click()');
  if (mfaSetupKey) {
    checks.step("ADMIN_MFA_PENDING");
    let ready = false;
    for (let i = 0; i < 100; i++) {
      ready = await evaluate(
        '!!document.querySelector("input[name=mfa-code]")',
      );
      if (ready) break;
      await delay(100);
    }
    assert.ok(ready, "MFA step missing");
    if (m1OverflowBefore !== undefined) {
      for (let i = 0; i < 100; i++) {
        if (
          await evaluate(
            '!document.querySelector("dialog[open]") && document.body.style.overflow!=="hidden"',
          )
        )
          break;
        await delay(100);
      }
      assert.equal(
        await evaluate("document.body.style.overflow"),
        m1OverflowBefore,
        "MFA transition unmount restores body scroll",
      );
      assert.equal(
        await evaluate('!!document.querySelector("dialog[open]")'),
        false,
      );
    }
    await verifyM1Visuals({ send, evaluate, phase: "mfa", prefix: "admin" });
    assert.equal(await evaluate("location.pathname"), "/login");
    assert.equal(
      (await send("Network.getCookies", { urls: [baseUrl] })).cookies.some(
        (c) => c.name === "nexora_session",
      ),
      false,
    );
    const pendingCookies = (
      await send("Network.getCookies", {
        urls: [baseUrl + "/api/auth/mfa/verify"],
      })
    ).cookies;
    assert.ok(
      pendingCookies.some(
        (c) =>
          c.name === "nexora_mfa_token" &&
          c.httpOnly &&
          c.path === "/api/auth/mfa" &&
          c.sameSite === "Strict",
      ),
    );
    // Native Chromium cookie selection: no manually supplied Cookie header.
    assert.equal(
      (
        await send("Network.getCookies", {
          urls: [baseUrl + "/api/auth/logout"],
        })
      ).cookies.some((c) => c.name === "nexora_mfa_token"),
      false,
    );
    checks.status(
      await evaluate(
        'fetch("/api/auth/logout",{method:"POST"}).then(r=>r.status)',
      ),
      200,
    );
    assert.ok(
      (
        await send("Network.getCookies", {
          urls: [baseUrl + "/api/auth/mfa/cancel"],
        })
      ).cookies.some((c) => c.name === "nexora_mfa_token"),
    );
    const composeMfa = [
      "compose",
      "-f",
      "compose.yml",
      ...(process.env.NEXORA_COMPOSE_OVERRIDE
        ? ["-f", process.env.NEXORA_COMPOSE_OVERRIDE]
        : []),
    ];
    const restartMfaApi = async () => {
      const result = spawnSync("docker", [...composeMfa, "restart", "api"], {
        stdio: "pipe",
        timeout: 45000,
      });
      assert.equal(result.status, 0);
      const deadline = Date.now() + 30000;
      let ready = false;
      while (Date.now() < deadline) {
        try {
          ready =
            (
              await fetch(baseUrl + "/api/health/ready", {
                signal: AbortSignal.timeout(2000),
              })
            ).status === 200;
        } catch {
          /* actual runtime restart */
        }
        if (ready) break;
        await delay(100);
      }
      assert.ok(ready, "API did not recover from restart");
    };
    checks.step("ADMIN_PENDING_CHALLENGE_API_RESTART");
    await restartMfaApi();
    await send("Fetch.enable", {
      patterns: [
        { urlPattern: "*/api/auth/mfa/verify", requestStage: "Request" },
      ],
    });
    const submitCode = async (value) => {
      await evaluate('document.querySelector("input[name=mfa-code]").focus()');
      await send("Input.insertText", { text: value });
      mfaStatus = undefined;
      pausedMfa = undefined;
      await evaluate('document.querySelector("button[type=submit]").click()');
      for (let i = 0; i < 100 && !pausedMfa; i++) await delay(20);
      assert.ok(pausedMfa, "Expected paused MFA request");
      assert.equal(
        await evaluate(
          'document.querySelector("button[type=submit]").disabled',
        ),
        true,
      );
      await send("Fetch.continueRequest", { requestId: pausedMfa });
      for (let i = 0; i < 100 && mfaStatus === undefined; i++) await delay(100);
      return mfaStatus;
    };
    checks.step("ADMIN_MFA_ERROR_RETRY");
    let wrong = "000000";
    const valid = new Set([-1, 0, 1].map((o) => totp(mfaSetupKey, o)));
    while (valid.has(wrong)) wrong = String(Number(wrong) + 1).padStart(6, "0");
    checks.status(await submitCode(wrong), 401);
    assert.equal(await evaluate("location.pathname"), "/login");
    for (let i = 0; i < 100; i++) {
      if (
        await evaluate(
          '!!document.querySelector("[role=alert]") && !document.querySelector("button[type=submit]").disabled',
        )
      )
        break;
      await delay(50);
    }
    assert.equal(
      await evaluate('!!document.querySelector("[role=alert]")'),
      true,
    );
    // Exercise recovery entry without putting a recovery code in URL/storage.
    await evaluate(
      'Array.from(document.querySelectorAll("button")).find(b=>b.textContent.includes("Dùng mã khôi phục")).click()',
    );
    assert.equal(
      await evaluate(
        'document.querySelector("input[name=mfa-code]").maxLength',
      ),
      35,
    );
    await evaluate(
      'Array.from(document.querySelectorAll("button")).find(b=>b.textContent.includes("Dùng ứng dụng xác thực")).click()',
    );
    checks.step("ADMIN_MFA_EXPIRED_CHALLENGE");
    assert.match(username, /^[a-z_]+$/);
    sql(
      `UPDATE mfa_challenges SET expires_at=now()-interval '1 second' WHERE user_id=(SELECT id FROM users WHERE username='${username}');`,
    );
    checks.status(await submitCode(totp(mfaSetupKey)), 401);
    for (let i = 0; i < 100; i++) {
      if (
        await evaluate(
          '!document.querySelector("button[type=submit]").disabled',
        )
      )
        break;
      await delay(50);
    }
    const cancelClick = () =>
      evaluate(
        'Array.from(document.querySelectorAll("button")).find(b=>b.textContent.includes("Hủy và quay lại")).click()',
      );
    const waitCancelError = async () => {
      for (let i = 0; i < 100; i++) {
        if (
          await evaluate(
            '!!document.querySelector("input[name=mfa-code]") && !!document.querySelector("[role=alert]") && !Array.from(document.querySelectorAll("button")).find(b=>b.textContent.includes("Hủy và quay lại")).disabled',
          )
        )
          return;
        await delay(50);
      }
      assert.fail("Cancel failure must retain MFA form and enabled retry");
    };
    checks.step("ADMIN_CANCEL_NETWORK_FAILURE");
    await send("Fetch.enable", {
      patterns: [
        { urlPattern: "*/api/auth/mfa/cancel", requestStage: "Request" },
      ],
    });
    pausedMfa = undefined;
    await cancelClick();
    for (let i = 0; i < 100 && !pausedMfa; i++) await delay(20);
    assert.ok(pausedMfa);
    await send("Fetch.failRequest", {
      requestId: pausedMfa,
      errorReason: "ConnectionFailed",
    });
    await waitCancelError();
    await send("Fetch.disable");
    checks.step("ADMIN_CANCEL_DATABASE_FAILURE");
    sql(
      "CREATE FUNCTION smoke_reject_cancel() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'controlled cancellation failure'; END $$; CREATE TRIGGER smoke_reject_cancel BEFORE DELETE ON mfa_challenges FOR EACH ROW EXECUTE FUNCTION smoke_reject_cancel();",
    );
    try {
      cancelStatus = undefined;
      await cancelClick();
      for (let i = 0; i < 100 && cancelStatus === undefined; i++)
        await delay(50);
      checks.status(cancelStatus, 500);
      await waitCancelError();
      assert.ok(
        (
          await send("Network.getCookies", {
            urls: [baseUrl + "/api/auth/mfa/cancel"],
          })
        ).cookies.some((c) => c.name === "nexora_mfa_token"),
      );
    } finally {
      sql(
        "DROP TRIGGER smoke_reject_cancel ON mfa_challenges; DROP FUNCTION smoke_reject_cancel();",
      );
    }
    checks.step("ADMIN_CANCEL_RETRY_SUCCESS");
    cancelStatus = undefined;
    await cancelClick();

    for (let i = 0; i < 100; i++) {
      if (await evaluate('!!document.querySelector("input[name=username]")'))
        break;
      await delay(100);
    }
    checks.status(cancelStatus, 200);
    assert.equal(
      (
        await send("Network.getCookies", {
          urls: [baseUrl + "/api/auth/mfa/cancel"],
        })
      ).cookies.some((c) => c.name === "nexora_mfa_token"),
      false,
    );
    assert.equal(
      await evaluate('!!document.querySelector("dialog[open]")'),
      false,
      "Returning from MFA must not reopen the previous help overlay",
    );
    // Returning to password form only after the real scoped cookie was sent and revoked.
    await send("Fetch.enable", {
      patterns: [
        { urlPattern: "*/api/auth/mfa/verify", requestStage: "Request" },
      ],
    });
    await evaluate('document.querySelector("input[name=username]").focus()');
    await send("Input.insertText", { text: "" });
    // Username remains; password is cleared on entering the MFA step.
    await evaluate('document.querySelector("input[name=password]").focus()');
    await send("Input.insertText", { text: password });
    await evaluate('document.querySelector("button[type=submit]").click()');
    for (let i = 0; i < 100; i++) {
      if (await evaluate('!!document.querySelector("input[name=mfa-code]")'))
        break;
      await delay(100);
    }
    checks.step("ADMIN_MFA_SUCCESS");
    checks.status(await submitCode(totp(mfaSetupKey, 1)), 200);
    await send("Fetch.disable");
    const browserStorage = await evaluate(
      "JSON.stringify({...localStorage,...sessionStorage})",
    );
    for (const secret of [mfaSetupKey, ...recoveryCodes])
      assert.equal(browserStorage.includes(secret), false);
    restartMfaSession = restartMfaApi;
  }
  checks.step("LOGIN_RESPONSE_AND_NAVIGATION");
  let location;
  for (let i = 0; i < 150; i++) {
    try {
      location = await evaluate("window.location.pathname");
    } catch {
      await delay(100);
      continue;
    }
    if (location === "/settings") break;
    await delay(100);
  }
  checks.step("LOGIN_RESPONSE");
  assert.equal(loginUrl, `${baseUrl}/api/auth/login`);
  checks.status(loginStatus, 200);
  checks.step("PROTECTED_NAVIGATION");
  assert.equal(
    location,
    "/settings",
    "Browser did not reach protected return page",
  );
  const shellPresent = await evaluate(
    '!!document.querySelector("header[aria-label=\'Thanh công cụ đầu trang\']") && !!document.querySelector("aside")',
  );
  assert.ok(
    shellPresent,
    "Protected workspace must render AppShell for authenticated session",
  );
  await verifyM1Visuals({
    send,
    evaluate,
    phase: "shell",
    prefix: mfaSetupKey ? "admin" : "operator",
  });
  checks.step("CUSTOMER_ADMIN_UI");
  const customerOwnerProof = await verifyCustomerBrowser({
    send,
    evaluate,
    baseUrl,
    prefix: mfaSetupKey ? "admin" : "operator",
    checks,
    socket,
  });
  await verifyRetailBrowser({
    send,
    evaluate,
    socket,
    baseUrl,
    prefix: mfaSetupKey ? "admin" : "operator",
    checks,
  });
  await verifyCarrierBrowser({
    send,
    evaluate,
    socket,
    baseUrl,
    prefix: mfaSetupKey ? "admin" : "operator",
    checks,
  });
  checks.step("SESSION_COOKIE");
  const cookies = (await send("Network.getCookies", { urls: [baseUrl] }))
    .cookies;
  assert.ok(
    cookies.some(
      (cookie) => cookie.name === "nexora_session" && cookie.httpOnly,
    ),
    "Session cookie missing",
  );
  checks.step("SESSION_VALID");
  const session = await evaluate(
    'fetch("/api/auth/session").then(async res => ({status: res.status, data: await res.json()}))',
  );
  checks.status(session.status, 200);
  assert.equal(session.data.authenticated, true);
  assert.equal(session.data.user.username, username);
  if (restartMfaSession) {
    checks.step("ADMIN_MFA_SESSION_API_RESTART");
    await restartMfaSession();
    checks.status(
      await evaluate('fetch("/api/auth/session").then(r=>r.status)'),
      200,
    );
  }

  if (mfaSetupKey) {
    checks.step("ADMIN_MFA_SECRET_PRIVACY");
    const html = await fetch(baseUrl + "/login").then((r) => r.text());
    for (const value of [mfaSetupKey, ...recoveryCodes])
      assert.equal(html.includes(value), false);
    assert.equal(
      await evaluate(
        'document.cookie.includes("nexora_session") || document.cookie.includes("nexora_mfa_token")',
      ),
      false,
    );
    const href = await evaluate("location.href");
    for (const value of [mfaSetupKey, ...recoveryCodes])
      assert.equal(href.includes(value), false);
  }
  checks.step("OPERATOR_SETUP_LINK");
  const operatorName = "browser-" + Date.now();
  const created = await evaluate(
    `fetch("/api/admin/operators",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({username:${JSON.stringify(operatorName)}})}).then(async r=>({status:r.status,data:await r.json()}))`,
  );
  checks.status(created.status, 201);
  const setupUrl = new URL(created.data.setupUrl);
  setupSecret = new URLSearchParams(setupUrl.hash.slice(1)).get("token");
  assert.ok(!!setupSecret && setupUrl.origin === new URL(baseUrl).origin);
  await verifyAccountMenu({
    send,
    evaluate,
    socket,
    baseUrl,
    prefix: "admin",
    checks,
  });
  checks.step("ADMIN_ACCOUNT_MENU_LOGOUT");
  await evaluate(
    `document.querySelector('button[aria-label^="Tài khoản người dùng"]').click()`,
  );
  await evaluate(
    `document.querySelector('button[aria-label="Đăng xuất khỏi hệ thống"]').click()`,
  );
  for (let i = 0; i < 100; i++) {
    if (await evaluate('location.pathname==="/login"')) break;
    await delay(100);
  }
  assert.equal(await evaluate("location.pathname"), "/login");
  checks.step("SESSION_REVOKED");
  checks.status(
    await evaluate('fetch("/api/auth/session").then(res => res.status)'),
    401,
  );
  checks.step("REVOKED_SESSION_PROTECTED_REDIRECT");
  await send("Page.navigate", { url: `${baseUrl}/settings` });
  let revokedRedirected = false;
  for (let i = 0; i < 100; i++) {
    const p = await evaluate("window.location.pathname");
    if (p === "/login") {
      revokedRedirected = true;
      break;
    }
    await delay(100);
  }
  assert.ok(
    revokedRedirected,
    "Revoked session must redirect to /login when visiting protected workspace",
  );
  checks.step("SETUP_FRAGMENT_PRIVACY");
  await send("Page.navigate", { url: created.data.setupUrl });
  let setupReady = false;
  for (let i = 0; i < 100; i++) {
    setupReady = await evaluate(
      'location.pathname==="/setup" && location.hash==="" && !!document.querySelector("input[name=confirmation]:not(:disabled)")',
    );
    if (setupReady) break;
    await delay(100);
  }
  assert.ok(setupReady, "Setup did not consume and clear fragment");
  const privacy = await evaluate(
    `fetch("/setup",{cache:"no-store"}).then(async r=>({referrer:r.headers.get("referrer-policy"),cache:r.headers.get("cache-control"),safe:!(await r.text()).includes(${JSON.stringify(setupSecret)})}))`,
  );
  assert.equal(privacy.referrer, "no-referrer");
  assert.ok(privacy.cache.includes("no-store"));
  assert.equal(privacy.safe, true);
  assert.equal(
    await evaluate(
      `JSON.stringify({...localStorage,...sessionStorage}).includes(${JSON.stringify(setupSecret)})`,
    ),
    false,
  );
  for (const name of ["password", "confirmation"]) {
    await evaluate(`document.querySelector('input[name=${name}]').focus()`);
    await send("Input.insertText", { text: password });
  }
  await evaluate('document.querySelector("button[type=submit]").click()');
  let setupComplete = false;
  for (let i = 0; i < 100; i++) {
    if (await evaluate('location.pathname==="/login"')) {
      setupComplete = true;
      break;
    }
    await delay(100);
  }
  checks.status(setupStatus, 200);
  assert.ok(setupComplete);
  assert.equal(leakedSetupSecret, false);
  assert.equal(
    (await send("Network.getCookies", { urls: [baseUrl] })).cookies.some(
      (c) => c.name === "nexora_session",
    ),
    false,
  );
  checks.status(
    await evaluate('fetch("/api/auth/session").then(r=>r.status)'),
    401,
  );
  checks.step("OPERATOR_LOCAL_LOGIN");
  checks.status(
    await evaluate(
      `fetch("/api/auth/login",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({username:${JSON.stringify(operatorName)},password:${JSON.stringify(password)}})}).then(r=>r.status)`,
    ),
    200,
  );
  checks.step("CUSTOMER_OPERATOR_UI");
  await verifyCustomerBrowser({
    send,
    evaluate,
    baseUrl,
    prefix: "second-operator",
    foreignId: customerOwnerProof,
    checks,
    socket,
  });
  await verifyRetailBrowser({
    send,
    evaluate,
    socket,
    baseUrl,
    prefix: "second-operator",
    checks,
  });
  await verifyCarrierBrowser({
    send,
    evaluate,
    socket,
    baseUrl,
    prefix: "second-operator",
    checks,
  });
  if (assignmentE2E) {
    checks.step("RETAIL_ASSIGNMENT_ACTORS");
    await validateAssignmentRuntime(assignmentE2E, baseUrl);
    const operator = await evaluate(
      'fetch("/api/auth/session").then(async res => ({status: res.status, data: await res.json()}))',
    );
    assert.equal(operator.status, 200);
    assert.equal(operator.data.authenticated, true);
    const actor = operator.data.user;
    const foreign = session.data.user;
    assert.equal(actor.username, operatorName);
    assert.notEqual(actor.id, foreign.id);
    assert.ok(isUuid(actor.id) && isUuid(foreign.id));
    const db = (query) => sql(query, assignmentE2E.postgres);
    const readActor = ({ id }) =>
      JSON.parse(
        db(
          `SELECT json_build_object('username',username,'role',role) FROM users WHERE id='${id}'`,
        ),
      );
    const actualOperator = readActor(actor);
    const actualForeign = readActor(foreign);
    assert.deepEqual(actualOperator, {
      username: actor.username,
      role: "OPERATOR",
    });
    assert.equal(actualForeign.username, foreign.username);
    assert.ok(["ADMIN", "OPERATOR"].includes(actualForeign.role));
    console.log(
      "Authenticated assignment actors matched disposable PostgreSQL",
    );
    checks.step("RETAIL_ASSIGNMENT_FIXTURES");
    const namespace = assignmentE2E.project.slice(-12);
    const customers = ["A", "B", "C", "D"].map((suffix, n) => ({
      id: randomUUID(),
      name: `E2E ${namespace} ${suffix}`,
      owner: n === 3 ? foreign.id : actor.id,
      phone: `+8490912390${n}`,
    }));
    const shipments = [null, customers[0].id, null, customers[3].id, null].map(
      (customer, n) => ({
        id: randomUUID(),
        tracking: `E2E${namespace}S${n + 1}`,
        customer,
        owner: n === 3 ? foreign.id : actor.id,
      }),
    );
    const providerShipment = shipments[4];
    const providerSource = randomUUID();
    const providerKey = "fixture:" + providerShipment.id;
    const providerHash = createHash("sha256").update(providerKey).digest("hex");
    const customerIds = customers.map(({ id }) => `'${id}'`).join(",");
    const shipmentIds = shipments.map(({ id }) => `'${id}'`).join(",");
    db(`BEGIN;
      INSERT INTO customers(id,owner_user_id,created_by_user_id,name,phone_normalized,updated_at)
      VALUES ${customers.map((c) => `('${c.id}','${c.owner}','${c.owner}','${c.name}','${c.phone}',now())`).join(",")};
      INSERT INTO shipments(id,owner_user_id,tracking_code,shipment_kind,customer_id,updated_at)
      VALUES ${shipments.map((s) => `('${s.id}','${s.owner}','${s.tracking}','RETAIL_PARCEL',${s.customer ? `'${s.customer}'` : "NULL"},now())`).join(",")};
      INSERT INTO sync_source_identities
        (id,owner_user_id,provider,external_account_id,sync_type,source_key_scheme,source_key,source_key_hash)
        VALUES ('${providerSource}','${actor.id}','uniship','runtime-fixture','SHIPMENT',
                'UNISHIP_SHIPMENT_ID_V1','${providerKey}','${providerHash}');
      UPDATE shipments SET provider='uniship',source_identity_id='${providerSource}'
        WHERE id='${providerShipment.id}';
      COMMIT;`);
    const snapshot = () =>
      [
        db(`SELECT (pg_control_system()).system_identifier,
        (SELECT md5(string_agg(row_to_json(u)::text, ',' ORDER BY u.user_id))
          FROM user_credentials u WHERE u.user_id IN ('${actor.id}','${foreign.id}')),
        (SELECT md5(string_agg(row_to_json(u)::text, ',' ORDER BY u.id))
          FROM users u WHERE u.id IN ('${actor.id}','${foreign.id}')),
        (SELECT md5(row_to_json(s)::text) FROM shipments s WHERE s.id='${providerShipment.id}'),
        (SELECT md5(row_to_json(s)::text) FROM sync_source_identities s WHERE s.id='${providerSource}')`),
        docker([
          "exec",
          assignmentE2E.postgres,
          "sha256sum",
          "/config/postgres_password",
        ]),
        docker([
          "exec",
          assignmentService("api").Id,
          "sha256sum",
          "/runtime-config/postgres_app_password",
        ]),
        docker([
          "exec",
          assignmentService("sync-worker").Id,
          "sha256sum",
          "/sync-config/postgres_sync_password",
        ]),
      ].join("\n");
    let drifted = false;
    let previous;
    let phaseFailure;
    try {
      await verifyRetailAssignmentE2E({
        send,
        evaluate,
        socket,
        baseUrl,
        checks,
        customers,
        shipments,
        actorId: actor.id,
        readShipment: (id) => {
          assert.ok(shipments.some((s) => s.id === id));
          return JSON.parse(
            db(`SELECT row_to_json(s) FROM shipments s WHERE id='${id}'`),
          );
        },
        readCustomer: (id) => {
          assert.ok(customers.some((c) => c.id === id));
          return JSON.parse(
            db(
              `SELECT json_build_object('owner',owner_user_id,'status',status,'code',code) FROM customers WHERE id='${id}'`,
            ),
          );
        },
        induceAssignmentDrift: async () => {
          await validateAssignmentRuntime(assignmentE2E, baseUrl);
          assert.equal(db(assignmentGrants), restrictedAssignmentGrants);
          previous = snapshot();
          drifted = true;
          db(`REVOKE UPDATE(customer_id, updated_by_user_id, updated_at)
              ON public.shipments FROM nexora_app`);
          assert.equal(db(assignmentGrants), "f|f|f|f|f|f");
          await assignmentHealth(baseUrl, false);
        },
        readAssignmentDiagnostic: (requestId) => {
          assert.ok(isUuid(requestId));
          const logs = spawnSync(
            "docker",
            ["logs", "--tail", "80", assignmentE2E.api],
            {
              encoding: "utf8",
              timeout: 15_000,
            },
          );
          assert.equal(logs.status, 0);
          const entries = (logs.stdout + logs.stderr)
            .split("\n")
            .flatMap((line) => {
              try {
                return [JSON.parse(line)];
              } catch {
                return [];
              }
            })
            .filter(
              (entry) =>
                entry.event === "http_error" && entry.requestId === requestId,
            );
          assert.deepEqual(entries, [
            {
              level: "error",
              event: "http_error",
              requestId,
              status: 500,
              errorCode: "P2010",
              sqlState: "42501",
            },
          ]);
          return entries[0];
        },
        restoreAssignmentRuntime: async () => {
          const result = await verifyAssignmentUpgrade({
            context: assignmentE2E,
            db,
            snapshot,
            before: previous,
          });
          drifted = false;
          return result;
        },
        deactivateTarget: () =>
          db(
            `UPDATE customers SET status='INACTIVE' WHERE id='${customers[2].id}' AND owner_user_id='${actor.id}'`,
          ),
      });
    } catch (error) {
      phaseFailure = error;
    }
    try {
      if (drifted) {
        const job = assignmentService("db-runtime");
        assert.equal(
          job.Config.Labels["com.docker.compose.project"],
          assignmentE2E.project,
        );
        assert.equal(
          job.Config.Labels["com.docker.compose.service"],
          "db-runtime",
        );
        docker(["start", "-a", job.Id]);
        assert.equal(db(assignmentGrants), restrictedAssignmentGrants);
      }
    } catch (error) {
      phaseFailure ??= error;
      console.error("Disposable runtime grant cleanup failed");
    }
    try {
      db(
        `BEGIN; DELETE FROM shipments WHERE id IN (${shipmentIds}); DELETE FROM sync_source_identities WHERE id='${providerSource}'; DELETE FROM customers WHERE id IN (${customerIds}); COMMIT;`,
      );
    } catch (error) {
      if (!phaseFailure) throw error;
      console.error("Scoped assignment fixture cleanup failed");
    }
    if (phaseFailure) throw phaseFailure;
  }
  checks.step("OPERATOR_ACCOUNT_MENU_LOGOUT");
  await send("Page.navigate", { url: baseUrl + "/settings" });
  let accountReady = false;
  for (let i = 0; i < 100; i++) {
    accountReady = await evaluate(`(() => {
      if (document.readyState !== "complete") return false;
      const trigger = document.querySelector('button[aria-label^="Tài khoản người dùng"]');
      const logout = document.querySelector('button[aria-label="Đăng xuất khỏi hệ thống"]');
      if (trigger?.getAttribute("aria-expanded") === "true" && logout && !logout.disabled) return true;
      // Only a harmless menu toggle is probed; logout is submitted once below.
      if (trigger?.getAttribute("aria-expanded") !== "true") trigger?.click();
      return false;
    })()`);
    if (accountReady) break;
    await delay(100);
  }
  assert.equal(accountReady, true, "Account menu did not become interactive");
  await verifyAccountMenu({
    send,
    evaluate,
    socket,
    baseUrl,
    prefix: "operator",
    checks,
  });
  await evaluate(
    `document.querySelector('button[aria-label^="Tài khoản người dùng"]').click()`,
  );
  await evaluate(
    `document.querySelector('button[aria-label="Đăng xuất khỏi hệ thống"]').click()`,
  );
  for (let i = 0; i < 100; i++) {
    if (await evaluate('location.pathname==="/login"')) break;
    await delay(100);
  }
  assert.equal(await evaluate("location.pathname"), "/login");
  checks.status(
    await evaluate('fetch("/api/auth/session").then(r=>r.status)'),
    401,
  );
  if (mfaSetupKey) {
    checks.step("COEXISTING_SESSION_AND_PENDING_COOKIE_SCOPE");
    const browserLogin = (name) =>
      evaluate(
        `fetch("/api/auth/login",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({username:${JSON.stringify(name)},password:${JSON.stringify(password)}})}).then(r=>r.status)`,
      );
    checks.status(await browserLogin(username), 200);
    checks.status(await browserLogin(operatorName), 200);
    const before = (
      await send("Network.getCookies", {
        urls: [baseUrl + "/api/auth/mfa/cancel"],
      })
    ).cookies;
    assert.ok(before.some((c) => c.name === "nexora_session"));
    assert.ok(before.some((c) => c.name === "nexora_mfa_token"));
    cookieRequests.clear();
    requestUrls.clear();
    checks.status(
      await evaluate(
        'fetch("/api/auth/logout",{method:"POST"}).then(r=>r.status)',
      ),
      200,
    );
    checks.status(
      await evaluate('fetch("/api/auth/session").then(r=>r.status)'),
      401,
    );
    assert.ok(
      (
        await send("Network.getCookies", {
          urls: [baseUrl + "/api/auth/mfa/cancel"],
        })
      ).cookies.some((c) => c.name === "nexora_mfa_token"),
    );
    checks.status(
      await evaluate(
        'fetch("/api/auth/mfa/cancel",{method:"POST"}).then(r=>r.status)',
      ),
      200,
    );
    for (let i = 0; i < 100; i++) {
      if (
        [...requestUrls]
          .filter(
            ([, url]) =>
              url.endsWith("/api/auth/logout") ||
              url.endsWith("/api/auth/mfa/cancel"),
          )
          .every(([id]) => cookieRequests.has(id))
      )
        break;
      await delay(20);
    }
    const transport = (suffix) =>
      [...requestUrls]
        .filter(([, url]) => url.endsWith(suffix))
        .map(([id]) => cookieRequests.get(id));
    assert.deepEqual(transport("/api/auth/logout"), [
      { pending: false, session: true },
    ]);
    assert.deepEqual(transport("/api/auth/mfa/cancel"), [
      { pending: true, session: false },
    ]);
    assert.equal(
      (
        await send("Network.getCookies", {
          urls: [baseUrl + "/api/auth/mfa/cancel"],
        })
      ).cookies.some((c) => c.name === "nexora_mfa_token"),
      false,
    );
  }
  checks.step("IN_PAGE_WORKSPACE_SESSION_EXPIRATION");
  // 1. Authenticate operator using real login endpoint
  const inPageLogin = await evaluate(
    `fetch("/api/auth/login",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({username:${JSON.stringify(operatorName)},password:${JSON.stringify(password)}})}).then(r=>r.status)`,
  );
  checks.status(inPageLogin, 200);

  // 2. Navigate directly to /customers?page=2 in the real browser
  await send("Page.navigate", { url: `${baseUrl}/customers?page=2` });
  let customerPageReady = false;
  for (let i = 0; i < 150; i++) {
    try {
      customerPageReady = await evaluate(`(() => {
        if (location.pathname !== "/customers" || !location.search.includes("page=2")) return false;
        if (!document.querySelector("h1#customer-heading")) return false;
        const reloadBtn = document.querySelector('button[aria-label="Làm mới"]');
        if (!reloadBtn || reloadBtn.disabled) return false;
        const accountMenu = document.querySelector('button[aria-label^="Tài khoản người dùng"]');
        if (!accountMenu) return false;
        return true;
      })()`);
      if (customerPageReady) break;
    } catch {
      // In-flight document load context transition
    }
    await delay(100);
  }
  assert.equal(
    customerPageReady,
    true,
    "Customer page 2 did not load properly with interactive reload button",
  );

  // 3 & 4. Verify AppShell is rendered, authenticated, and initial URL is preserved
  assert.equal(
    await evaluate("location.pathname + location.search"),
    "/customers?page=2",
    "Current URL must be /customers?page=2",
  );

  // 5. Install mutation observer to capture workspace boundary alert during transition
  await evaluate(`(() => {
    window.__nexora_expired_alert_rendered = false;
    const observer = new MutationObserver(() => {
      const alert = document.querySelector('[role=alert]');
      if (alert && alert.textContent.includes('Phiên làm việc đã hết hạn')) {
        window.__nexora_expired_alert_rendered = true;
      }
    });
    observer.observe(document.body, { childList: true, subtree: true });
  })()`);

  // 6. Revoke session directly from backend PostgreSQL database
  sql(
    `UPDATE sessions SET expires_at=to_timestamp(0) WHERE user_id IN (SELECT id FROM users WHERE username='${operatorName}');`,
  );

  // 7. Browser remains on /customers?page=2; trigger protected API call via UI button click
  assert.equal(await evaluate("location.pathname"), "/customers");
  await evaluate(
    "document.querySelector('button[aria-label=\"Làm mới\"]').click()",
  );

  // 8. Verify Workspace Auth Boundary receives event, renders alert, and navigates to /login
  let alertMasked = false;
  let loginRedirected = false;
  for (let i = 0; i < 150; i++) {
    try {
      const state = await evaluate(`(() => {
        const alert = document.querySelector('[role=alert]');
        const hasAlert = alert && alert.textContent.includes('Phiên làm việc đã hết hạn');
        const observed = window.__nexora_expired_alert_rendered;
        const isLogin = location.pathname === "/login";
        return { hasAlert: Boolean(hasAlert || observed), isLogin };
      })()`);
      if (state?.hasAlert) alertMasked = true;
      if (state?.isLogin) {
        loginRedirected = true;
        break;
      }
    } catch {
      // In-flight route transition context change
    }
    await delay(50);
  }
  assert.equal(
    alertMasked,
    true,
    "Expired session masking alert must be rendered at workspace boundary",
  );
  assert.equal(
    loginRedirected,
    true,
    "In-page 401 must trigger navigation to /login",
  );

  let loginSearchParams;
  for (let i = 0; i < 50; i++) {
    try {
      loginSearchParams = await evaluate(
        `new URLSearchParams(location.search).get("from")`,
      );
      if (loginSearchParams) break;
    } catch {
      // in flight
    }
    await delay(50);
  }
  assert.equal(
    loginSearchParams,
    "/customers?page=2",
    "Login 'from' parameter must preserve exact original path and query (/customers?page=2)",
  );

  // 9. Verify no redirect loop
  await delay(500);
  assert.equal(
    await evaluate("location.pathname"),
    "/login",
    "Browser must stay at /login without redirect loop",
  );
  if (process.env.COMPOSE_PROJECT_NAME) {
    checks.step("SETUP_SERVER_LOG_PRIVACY");
    const args = ["compose", "-f", "compose.yml"];
    if (process.env.NEXORA_COMPOSE_OVERRIDE)
      args.push("-f", process.env.NEXORA_COMPOSE_OVERRIDE);
    args.push("logs", "--no-color", "api", "web");
    const logs = spawnSync("docker", args, {
      encoding: "utf8",
      timeout: 15000,
      maxBuffer: 8 * 1024 * 1024,
    });
    assert.equal(logs.status, 0);
    if (mfaSetupKey)
      for (const secret of [mfaSetupKey, ...recoveryCodes])
        assert.equal(logs.stdout.includes(secret), false);
    assert.equal(
      logs.stdout.includes(setupSecret),
      false,
      "Setup token leaked into server logs",
    );
  }
  checks.step("SSR_CLIENT_HYDRATION");
  assert.equal(
    hydrationMismatchCount,
    0,
    "React reported server/client hydration mismatch in the actual browser",
  );
  console.log(
    "Actual browser unified Login, fragment Setup privacy, no auto-login, OPERATOR login, cookies and Logout PASS",
  );
} catch (error) {
  console.error(
    "BROWSER_LOGIN_SMOKE_ERROR_DIAGNOSTIC",
    error?.message,
    error?.stack,
  );
  checks.failure(error);
  process.exitCode = 1;
} finally {
  socket?.close();
  child.kill();
  await exited;
  try {
    await rm(profile, {
      recursive: true,
      force: true,
      maxRetries: 5,
      retryDelay: 100,
    });
  } catch {
    // Best-effort cleanup of temporary browser profile in tmpdir
  }
}
