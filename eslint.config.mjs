import domainVocabulary from "./scripts/eslint-rules/no-domain-vocabulary-literals.mjs";
import noUnsafeRawSql from "./scripts/eslint-rules/no-unsafe-raw-sql.mjs";
import readableRawSql from "./scripts/eslint-rules/readable-raw-sql.mjs";
import js from "@eslint/js";
import ts from "typescript-eslint";
const webRequestFiles = [
  "apps/web/{app,features,components,lib,hooks}/**/*.{ts,tsx}",
];
const webRequestTestFiles = [
  "**/{test,tests,__tests__,__fixtures__}/**",
  "**/*.{test,spec,d}.ts",
  "**/*.{test,spec}.tsx",
];
const workspaceTransport = "apps/web/lib/api/workspace-client.ts";
const serverSession = "apps/web/lib/api/session.ts";
const loginForm = "apps/web/app/login/LoginForm.tsx";
const setupForm = "apps/web/app/setup/SetupForm.tsx";
const accountMenu = "apps/web/components/app-shell/AccountMenu.tsx";
const internalSdkImport = {
  name: "openapi-fetch",
  message: "Import the Nexora SDK through its public entry point.",
};
const directSdkFactory = {
  name: "@nexora/sdk",
  importNames: ["createNexoraClient"],
  allowTypeImports: true,
  message: "Use createWorkspaceApiClient for workspace requests.",
};
const internalTransportImports = [
  {
    group: ["openapi-fetch/*", "@nexora/sdk/*"],
    message:
      "Use the Nexora SDK public types and the approved request boundary.",
  },
];
const rawFetchMessage = "Use the approved HTTP request boundary.";
const bareFetch =
  "CallExpression[callee.type='Identifier'][callee.name='fetch']";
const memberFetch =
  "CallExpression[callee.type='MemberExpression']:matches([callee.property.name='fetch'][callee.computed=false], [callee.property.value='fetch'])";
const browserFetch = `${memberFetch}[callee.object.name='window']`;
const globalFetch = `${memberFetch}[callee.object.name='globalThis']`;
const sdkMethods = "/^(GET|HEAD|POST|PUT|PATCH|DELETE|OPTIONS|TRACE|request)$/";
const requestFetchOverride = {
  selector: `CallExpression[callee.type='MemberExpression']:matches([callee.property.name=${sdkMethods}], [callee.property.value=${sdkMethods}]) > ObjectExpression.arguments > Property:matches([key.name='fetch'][computed=false], [key.value='fetch'])`,
  message: "Configure fetch at the Workspace client boundary.",
};

function requestSyntax(...rawFetchSelectors) {
  return [
    "error",
    requestFetchOverride,
    ...rawFetchSelectors.map((selector) => ({
      selector,
      message: rawFetchMessage,
    })),
  ];
}

function exceptPost(path) {
  return `${bareFetch}:not([arguments.0.value='${path}']:has(ObjectExpression.arguments:nth-child(2) > Property[computed=false][key.name='method'][value.value='POST']))`;
}

export default ts.config(
  {
    ignores: [
      "**/dist/**",
      "**/.contracts/**",
      "**/.next/**",
      "**/node_modules/**",
      "**/generated/**",
      "artifacts/**",
      "apps/web/next-env.d.ts",
    ],
  },
  {
    plugins: {
      nexora: {
        rules: {
          "no-domain-vocabulary-literals": domainVocabulary,
          "no-unsafe-raw-sql": noUnsafeRawSql,
          "readable-raw-sql": readableRawSql,
        },
      },
    },
  },
  {
    files: ["apps/api/src/{identity,carrier,customer,shipment}/**/*.ts"],
    ignores: [
      "**/test/**",
      "**/tests/**",
      "**/__tests__/**",
      "**/*.test.ts",
      "**/*.spec.ts",
      "**/*.d.ts",
    ],
    rules: { "nexora/no-domain-vocabulary-literals": "error" },
  },
  {
    files: [
      "apps/*/src/**/*.{ts,tsx,js,mjs,cjs}",
      "packages/*/src/**/*.{ts,tsx,js,mjs,cjs}",
    ],
    ignores: [
      "**/test/**",
      "**/tests/**",
      "**/__tests__/**",
      "**/*.test.*",
      "**/*.spec.*",
      "**/*.d.ts",
    ],
    rules: {
      "nexora/no-unsafe-raw-sql": "error",
      "nexora/readable-raw-sql": "error",
    },
  },
  {
    files: ["apps/api/src/{customer,shipment}/**/*.ts"],
    rules: { "no-nested-ternary": "error" },
  },
  js.configs.recommended,
  ...ts.configs.recommended,
  {
    files: ["**/*.{mjs,cjs}"],
    languageOptions: {
      globals: {
        process: "readonly",
        console: "readonly",
        Buffer: "readonly",
        fetch: "readonly",
        setTimeout: "readonly",
        require: "readonly",
        module: "readonly",
        __dirname: "readonly",
        URL: "readonly",
        AbortSignal: "readonly",
      },
    },
  },
  {
    files: ["**/*.cjs"],
    rules: { "@typescript-eslint/no-require-imports": "off" },
  },
  {
    files: webRequestFiles,
    ignores: webRequestTestFiles,
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: [internalSdkImport, directSdkFactory],
          patterns: internalTransportImports,
        },
      ],
      "no-restricted-syntax": requestSyntax(
        bareFetch,
        globalFetch,
        browserFetch,
      ),
    },
  },
  {
    files: [workspaceTransport, loginForm],
    rules: {
      "no-restricted-imports": [
        "error",
        { paths: [internalSdkImport], patterns: internalTransportImports },
      ],
    },
  },
  {
    files: [workspaceTransport],
    rules: { "no-restricted-syntax": requestSyntax(bareFetch, browserFetch) },
  },
  {
    files: [serverSession],
    rules: { "no-restricted-syntax": requestSyntax(globalFetch, browserFetch) },
  },
  {
    files: [setupForm],
    rules: {
      "no-restricted-syntax": requestSyntax(
        exceptPost("/api/auth/setup-password"),
        globalFetch,
        browserFetch,
      ),
    },
  },
  {
    files: [accountMenu],
    rules: {
      "no-restricted-syntax": requestSyntax(
        exceptPost("/api/auth/logout"),
        globalFetch,
        browserFetch,
      ),
    },
  },
);
