import assert from "node:assert/strict";
import { test } from "node:test";
import { ESLint } from "eslint";

const lint = new ESLint();
const feature = "apps/web/features/example/api.ts";
const session = "apps/web/lib/api/session.ts";
const setup = "apps/web/app/setup/SetupForm.tsx";
const account = "apps/web/components/app-shell/AccountMenu.tsx";
const login = "apps/web/app/login/LoginForm.tsx";
const transport = "apps/web/lib/api/workspace-client.ts";

async function rulesFor(filePath, source) {
  const [result] = await lint.lintText(source, { filePath });
  assert.equal(result.fatalErrorCount, 0);
  return result.messages.map(({ ruleId }) => ruleId);
}

test("Web request lint accepts Workspace SDK calls, type imports and exact boundary exceptions", async () => {
  const examples = [
    [
      feature,
      `import { createWorkspaceApiClient } from "../../lib/api/workspace-client.ts";
       import type { paths } from "@nexora/sdk";
       export type Schema = paths;
       export const list = () => createWorkspaceApiClient().GET("/api/customers",
         { signal: new AbortController().signal });`,
    ],
    [
      login,
      'import { createNexoraClient } from "@nexora/sdk"; export const client = createNexoraClient();',
    ],
    [
      transport,
      'import { createNexoraClient } from "@nexora/sdk"; export const client = createNexoraClient("", { fetch: (request) => globalThis.fetch(request) });',
    ],
    [
      session,
      "export const verify = () => fetch(`http://api/api/auth/session`);",
    ],
    [
      setup,
      'export const submit = () => fetch("/api/auth/setup-password", { method: "POST" });',
    ],
    [
      account,
      'export const logout = () => fetch("/api/auth/logout", { method: "POST" });',
    ],
    [
      "apps/web/features/example/api.test.ts",
      'export const fixture = () => fetch("/fixture");',
    ],
  ];
  for (const [file, source] of examples) {
    assert.deepEqual(await rulesFor(file, source), [], file);
  }
});

test("Web request lint rejects direct raw calls, factory imports and inline fetch overrides", async () => {
  const syntax = "no-restricted-syntax";
  const imports = "no-restricted-imports";
  const examples = [
    [feature, 'fetch("/api/customers");', syntax],
    [
      "apps/web/components/Example.tsx",
      'globalThis.fetch("/api/customers");',
      syntax,
    ],
    ["apps/web/app/orders/page.tsx", 'window.fetch("/api/customers");', syntax],
    [
      "apps/web/hooks/useOrder.ts",
      'globalThis["fetch"]("/api/customers");',
      syntax,
    ],
    [
      feature,
      'import { createNexoraClient as create } from "@nexora/sdk"; export const client = create();',
      imports,
    ],
    [
      feature,
      'import createClient from "openapi-fetch"; export const client = createClient();',
      imports,
    ],
    [
      feature,
      'import { createNexoraClient } from "@nexora/sdk/src/index.ts"; export const client = createNexoraClient();',
      imports,
    ],
    [
      transport,
      'import createClient from "openapi-fetch"; export const client = createClient();',
      imports,
    ],
    [
      feature,
      'export const read = (client, transport) => client.GET("/api/customers", { fetch: transport });',
      syntax,
    ],
    [
      feature,
      'export const read = (client, fetch) => client["GET"]("/api/customers", { fetch });',
      syntax,
    ],
    [
      feature,
      'export const read = (client, transport) => client.request("HEAD", "/api/customers", { "fetch": transport });',
      syntax,
    ],
    [account, 'fetch("/api/auth/session");', syntax],
    [account, 'fetch("/api/auth/logout");', syntax],
    [
      account,
      'export const logout = (method) => fetch("/api/auth/logout", { [method]: "POST" });',
      syntax,
    ],
    [account, 'fetch("/api/auth/logout", {}, { method: "POST" });', syntax],
    [
      setup,
      'globalThis.fetch("/api/auth/setup-password", { method: "POST" });',
      syntax,
    ],
    [login, 'fetch("/api/auth/session");', syntax],
    [
      session,
      'import { createNexoraClient } from "@nexora/sdk"; export const client = createNexoraClient();',
      imports,
    ],
  ];
  for (const [file, source, rule] of examples) {
    assert.deepEqual(await rulesFor(file, source), [rule], source);
  }
});
