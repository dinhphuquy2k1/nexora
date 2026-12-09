import { readdir, readFile, access } from "node:fs/promises";
import { readFileSync, lstatSync, realpathSync } from "node:fs";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import {
  resolve,
  dirname,
  relative,
  isAbsolute,
  basename,
  sep,
} from "node:path";
import { fileURLToPath } from "node:url";
import {
  HISTORICAL_TASKS,
  evidenceHeaderIndex,
  parseMetadata,
  section,
  tableCells,
  taskIdFromFilename,
  validateEvidence,
  withoutFencedCode,
} from "./docs-check-lib.mjs";

/**
 * ============================================================================
 * Nexora Preflight Policy, Governance & Duplication Guard
 * ============================================================================
 * Architecture Enforcement: ADR-008, ADR-009, PROJECT_RULES.md
 *
 * Tier 1 Screening: Fast dependency-free preflight heuristic guards.
 * Tier 2 Verification: TypeScript AST & ESLint rules (scripts/eslint-rules).
 * ============================================================================
 */

const UUID_PATTERN_REGEX =
  /\[[0-9a-fA-F-]+\]\{8\}-\[[0-9a-fA-F-]+\]\{4\}-\[[0-9a-fA-F-]+\]\{4\}/;
const HEX64_PATTERN_REGEX = /\[[0-9a-fA-F-]+\]\{64\}/;

export const EXPECTED_SKILL_SCENARIOS = [
  {
    id: "uuid-reuse",
    scenario: "New Customer UUID validator",
    expectedDecision: "REUSE_COMMON_UUID",
    rule: "Reuse canonical isUuid from apps/api/src/common/validation/uuid.ts instead of declaring a duplicate regex.",
  },
  {
    id: "phone-reuse",
    scenario: "New User.phone contact capability",
    expectedDecision: "INSPECT_AND_REUSE_PHONE_NUMBER_VO",
    rule: "Reuse neutral PhoneNumber VO from apps/api/src/common/value-objects/phone-number.ts; do not copy Customer domain parsing.",
  },
  {
    id: "country-reuse",
    scenario: "New Shipment recipient country",
    expectedDecision: "REUSE_NEUTRAL_COUNTRY_CODE",
    rule: "Reuse neutral CountryCode from apps/api/src/common/value-objects/country-code.ts; keep Shipment domain address policies independent.",
  },
  {
    id: "shared-status-web",
    scenario: "New CustomerStatus comparison in Web",
    expectedDecision: "IMPORT_SHARED_STATUS",
    rule: "Import CustomerStatus from @nexora/shared; do not declare duplicate status constants.",
  },
  {
    id: "customer-default-address",
    scenario: "Customer default-address transition",
    expectedDecision: "KEEP_CUSTOMER_AGGREGATE_RULE",
    rule: "Keep default-address selection and minimum cardinality rule inside CustomerAggregate; do not move to shared or service.",
  },
  {
    id: "active-user-lock",
    scenario: "ACTIVE user lock",
    expectedDecision: "KEEP_INDEPENDENT_TRANSACTION_LOGIC",
    rule: "Do not merge Identity and Carrier transaction logic merely because row-locking SQL looks similar.",
  },
  {
    id: "doc-only-change",
    scenario: "Simple documentation-only change",
    expectedDecision: "CLASSIFY_BOUNDED_NO_LARGE_DDD",
    rule: "Classify as BOUNDED; do not demand an unnecessary full DDD Aggregate design for documentation updates.",
  },
  {
    id: "significant-domain",
    scenario: "Significant new domain (e.g. Shipments)",
    expectedDecision: "REQUIRE_FULL_MODELING_PREFLIGHT",
    rule: "Require full DDD Modeling Preflight (ADR-008) and a recorded design/reuse plan before implementation.",
  },
  {
    id: "recorded-design-handed",
    scenario: "Existing recorded design handed to coding agent",
    expectedDecision: "IMPLEMENT_RECORDED_DESIGN_DIRECTLY",
    rule: "Implement the recorded design plan without requiring owner approval or restarting discovery.",
  },
  {
    id: "unexpected-conflict",
    scenario: "Unexpected architectural conflict detected during inspection",
    expectedDecision: "DOCUMENT_PLAN_ISSUE_AND_STOP",
    rule: "Stop and document a concrete PLAN ISSUE rather than silently overriding the recorded plan or project rules.",
  },
];

function isPlaceholderValue(val) {
  if (!val || typeof val !== "string") return true;
  const lower = val.toLowerCase().trim();
  return (
    lower.startsWith("<") ||
    lower.endsWith(">") ||
    lower === "todo" ||
    lower === "tbd" ||
    lower === "..." ||
    lower === "placeholder" ||
    lower === "none"
  );
}

/**
 * Tier 1: Checks a file for unauthorized duplicate implementations of canonical primitives.
 */
export function checkDuplicateValidationGuards(filePath, content) {
  const normalizedPath = filePath.replace(/\\/g, "/");
  const failures = [];

  // Exclude test files, fixtures, build output, and the canonical modules themselves
  if (
    normalizedPath.includes("/test/") ||
    normalizedPath.includes(".test.") ||
    normalizedPath.includes(".spec.") ||
    normalizedPath.includes("/fixtures/") ||
    normalizedPath.includes("/dist/") ||
    normalizedPath.includes("/scripts/")
  ) {
    return failures;
  }

  // 1. UUID Regex guard
  if (
    !normalizedPath.endsWith("apps/api/src/common/validation/uuid.ts") &&
    UUID_PATTERN_REGEX.test(content)
  ) {
    failures.push(
      `Duplicate UUID regex pattern detected in ${normalizedPath}. Must use isUuid from apps/api/src/common/validation/uuid.ts.`,
    );
  }

  // 2. Hex64 Regex guard
  if (
    !normalizedPath.endsWith("apps/api/src/common/validation/hex.ts") &&
    HEX64_PATTERN_REGEX.test(content)
  ) {
    failures.push(
      `Duplicate lowercase hex64 regex pattern detected in ${normalizedPath}. Must use isLowercaseHex64 from apps/api/src/common/validation/hex.ts.`,
    );
  }

  // 3. Direct libphonenumber-js import guard
  if (
    !normalizedPath.endsWith(
      "apps/api/src/common/value-objects/phone-number.ts",
    ) &&
    (content.includes('from "libphonenumber-js') ||
      content.includes("from 'libphonenumber-js") ||
      content.includes('require("libphonenumber-js') ||
      content.includes("require('libphonenumber-js"))
  ) {
    failures.push(
      `Direct libphonenumber-js import detected in ${normalizedPath}. Must use PhoneNumber from apps/api/src/common/value-objects/phone-number.ts.`,
    );
  }

  // 4. Direct i18n-iso-countries import guard
  if (
    !normalizedPath.endsWith(
      "apps/api/src/common/value-objects/country-code.ts",
    ) &&
    (content.includes('from "i18n-iso-countries') ||
      content.includes("from 'i18n-iso-countries") ||
      content.includes('require("i18n-iso-countries') ||
      content.includes("require('i18n-iso-countries"))
  ) {
    failures.push(
      `Direct i18n-iso-countries import detected in ${normalizedPath}. Must use CountryCode from apps/api/src/common/value-objects/country-code.ts.`,
    );
  }

  return failures;
}

/**
 * Parses the structured `## Design Review & Reuse Decision` section from a task document.
 */
export function parseStructuredDesignRecord(content) {
  const sectionHeader = "## Design Review & Reuse Decision";
  const sectionMatches = [
    ...content.matchAll(/^## Design Review & Reuse Decision\r?$/gm),
  ];
  const sectionIndex = sectionMatches[0]?.index ?? -1;
  if (sectionIndex === -1) {
    return {
      exists: false,
      error: `Missing required '${sectionHeader}' section.`,
      fields: {},
      failures: [`Missing required '${sectionHeader}' section.`],
    };
  }

  // Extract section text up to next ## heading or EOF
  const afterHeader = content.slice(sectionIndex + sectionHeader.length);
  const nextHeadingMatch = afterHeader.search(/\n##\s+/);
  const sectionText =
    nextHeadingMatch === -1
      ? afterHeader
      : afterHeader.slice(0, nextHeadingMatch);

  const lines = sectionText.split("\n");
  const fields = {};
  const duplicateKeys = new Set();
  const failures = [];

  const fieldKeyMap = {
    "task id": "taskId",
    classification: "classification",
    "plan revision": "planRevision",
    "design snapshot": "designSnapshot",
    "design sha-256": "designDigest",
    "reviewed baseline": "reviewedBaseline",
    "approval authority": "approvalAuthority",
    "approval status": "approvalStatus",
    "approval evidence": "approvalEvidence",
  };

  const statusMatches = [];

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    // Match lines like "- **Key**: Value" or "Key: Value" or "**Key**: Value"
    const match = trimmed.match(/^(?:-\s*)?\*{0,2}([^:*]+)\*{0,2}:\s*(.*)$/);
    if (!match) continue;

    const keyLower = match[1].trim().toLowerCase();
    const value = match[2].trim();

    if (keyLower === "approval status") {
      statusMatches.push(value);
    }

    const fieldName = fieldKeyMap[keyLower];
    if (fieldName) {
      if (fields[fieldName] !== undefined) {
        duplicateKeys.add(fieldName);
      } else {
        fields[fieldName] = value;
      }
    }
  }

  // Check duplicate status fields
  if (statusMatches.length > 1 || duplicateKeys.has("approvalStatus")) {
    failures.push(
      "Duplicate Approval status declarations in Design Review section.",
    );
  }

  for (const key of duplicateKeys) {
    if (key !== "approvalStatus")
      failures.push(`Duplicate ${key} declarations in Design Review section.`);
  }
  if (sectionMatches.length !== 1)
    failures.push("Duplicate Design Review section.");
  for (const key of ["designSnapshot", "designDigest"]) {
    if (fields[key]) fields[key] = fields[key].replace(/^`([^`]+)`$/, "$1");
  }
  if (fields.designDigest && !isDesignDigest(fields.designDigest))
    failures.push("Invalid Design SHA-256 format.");
  if (Boolean(fields.designSnapshot) !== Boolean(fields.designDigest))
    failures.push(
      "Design Snapshot and Design SHA-256 must be declared together.",
    );

  // Required fields
  const required = [
    ["taskId", "Task ID"],
    ["classification", "Classification"],
    ["planRevision", "Plan revision"],
    ["reviewedBaseline", "Reviewed baseline"],
  ];

  for (const [key, label] of required) {
    const val = fields[key];
    if (!val || val.length === 0) {
      failures.push(
        `Missing required field '${label}' in Design Review section.`,
      );
    } else if (isPlaceholderValue(val)) {
      failures.push(
        `Field '${label}' contains invalid placeholder value: '${val}'.`,
      );
    }
  }

  // Approval metadata is historical provenance only. Preserve it verbatim;
  // do not turn an old decision/status into a Plan-first execution gate.

  return {
    exists: true,
    sectionText,
    fields,
    statusMatches,
    failures,
  };
}

/**
 * Validates task markdown content for plan-first governance and reuse audit.
 */
export function validateTaskDesignGovernance(
  taskContent,
  taskPath = "",
  options = {},
) {
  const failures = [];
  const normalizedPath = taskPath.replace(/\\/g, "/");

  // Historical completed tasks are grandfathered from retrospective design review enforcement
  if (normalizedPath.includes("docs/tasks/completed/")) {
    return failures;
  }

  const mode =
    options.mode || (options.isPrBinding ? "implementation" : "structural");

  // If running in structural mode, and the task has no design record section,
  // it is an untouched historical task predating ADR-009 and is not retroactively invalidated.
  if (
    mode === "structural" &&
    !taskContent.includes("## Design Review & Reuse Decision")
  ) {
    return failures;
  }

  // 1. Parse structured section
  const parsed = options.taskRecord ?? parseStructuredDesignRecord(taskContent);
  if (!parsed.exists) {
    failures.push(parsed.error);
    return failures;
  }

  failures.push(...parsed.failures);

  const { fields } = parsed;

  // 2. Validate classification
  const classification = fields.classification?.toUpperCase();
  if (
    classification &&
    !["BOUNDED", "SIGNIFICANT", "SPIKE"].includes(classification)
  ) {
    failures.push(`Invalid Task Classification: '${fields.classification}'.`);
  }

  // 3. Plan-first implementation requires a valid snapshot, never owner approval.
  if (mode === "implementation") {
    if (!fields.designSnapshot || !isDesignDigest(fields.designDigest))
      failures.push(
        "Implementation requires Design Snapshot and valid Design SHA-256.",
      );
  }

  // 4. Validate Documentation Impact declaration
  if (
    !taskContent.includes("Documentation Impact: REQUIRED") &&
    !taskContent.includes("Documentation Impact: NONE")
  ) {
    failures.push(
      "Missing canonical Documentation Impact declaration (REQUIRED or NONE).",
    );
  }

  // 5. Validate Reuse & Design Audit Matrix
  // Must contain table with the required canonical columns
  const requiredMatrixHeaders = [
    "component",
    "existing implementations",
    "domain owner",
    "reuse alternatives",
    "selected approach",
    "rationale",
    "risks",
    "verification",
  ];

  const lowerContent = taskContent.toLowerCase();
  const missingHeaders = requiredMatrixHeaders.filter(
    (header) => !lowerContent.includes(header),
  );

  if (missingHeaders.length > 0) {
    failures.push(
      `Incomplete Reuse & Design Audit Matrix. Missing required columns/rows: ${missingHeaders.join(", ")}.`,
    );
  }

  // 6. For SIGNIFICANT tasks, verify deeper design requirements (Tactical DDD)
  if (classification === "SIGNIFICANT") {
    const hasInvariantsOrDDD =
      taskContent.includes("invariants") ||
      taskContent.includes("Aggregate") ||
      taskContent.includes("DDD") ||
      taskContent.includes("Tactical DDD") ||
      taskContent.includes("Value Objects");

    if (!hasInvariantsOrDDD) {
      failures.push(
        "SIGNIFICANT tasks must document domain invariants or Tactical DDD boundaries.",
      );
    }
  }

  return failures;
}

/**
 * Parses the canonical preflight block from a PR description.
 */
export function parsePrPreflightBlock(prBody) {
  if (typeof prBody !== "string" || !prBody.trim())
    return {
      exists: false,
      fields: {},
      failures: ["PR description/body is empty or missing."],
    };
  const fields = {},
    failures = [];
  const keys = {
    "task id": "taskId",
    task: "taskId",
    "task reference": "taskReference",
    "task ref": "taskReference",
    "plan revision": "planRevision",
    "plan rev": "planRevision",
    "design snapshot": "designSnapshot",
    "design sha-256": "designDigest",
  };
  for (const line of prBody.split(/\r?\n/)) {
    const match = line
      .trim()
      .match(/^(?:-\s*)?\*{0,2}([^:*]+)\*{0,2}:\s*(.*)$/);
    if (!match) continue;
    const name = match[1].trim(),
      key = keys[name.toLowerCase()];
    if (!key) continue;
    let value = match[2].trim().replace(/^`([^`]+)`$/, "$1");
    if (["taskReference", "designSnapshot"].includes(key)) {
      const link = value.match(/^\[[^\]]+\]\(([^)]+)\)$/);
      if (link) value = link[1];
    }
    if (Object.hasOwn(fields, key))
      failures.push(
        `Conflicting ${name} declarations in PR description (duplicate metadata).`,
      );
    else fields[key] = value;
  }
  return { exists: Object.keys(fields).length > 0, fields, failures };
}

const isDesignDigest = (value) =>
  typeof value === "string" && /^[0-9a-f]{64}$/.test(value);
export function computeDesignDigest(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

/** Checked repository files only; reject symlinks before reading through canonical paths. */
function readGovernedMarkdown(rootDir, ref, directory) {
  if (typeof ref !== "string" || !ref)
    throw Error("Missing governed Markdown path.");
  if (/^[A-Za-z][A-Za-z0-9+.-]*:/.test(ref))
    throw Error(`Reference must be in '${directory}/', not a URL: '${ref}'.`);
  if (
    isAbsolute(ref) ||
    ref.includes("\\") ||
    ref.split("/").some((part) => part === ".." || part === "." || !part)
  )
    throw Error(`Illegal path traversal in reference: '${ref}'.`);
  if (
    !ref.startsWith(directory + "/") ||
    ref.slice(directory.length + 1).includes("/")
  )
    throw Error(`Reference must be in '${directory}/': '${ref}'.`);
  if (!/^[A-Z]+-\d+-[A-Za-z0-9_.-]+\.md$/.test(basename(ref)))
    throw Error(`Invalid task/snapshot filename: '${ref}'.`);
  const root = realpathSync(rootDir);
  let path = root;
  for (const component of ref.split("/")) {
    path = resolve(path, component);
    const stat = lstatSync(path);
    if (stat.isSymbolicLink())
      throw Error(`Symlink in governed path: '${ref}'.`);
    if (path !== resolve(root, ref) && !stat.isDirectory())
      throw Error(`Non-directory path component: '${ref}'.`);
  }
  if (!lstatSync(path).isFile())
    throw Error(`Reference must be a regular Markdown file: '${ref}'.`);
  const physical = realpathSync(path),
    approved = realpathSync(resolve(root, directory));
  const rel = relative(approved, physical);
  if (!rel || rel === ".." || rel.startsWith(".." + sep) || isAbsolute(rel))
    throw Error(`Physical target outside '${directory}': '${ref}'.`);
  return { fullPath: physical, bytes: readFileSync(physical) };
}

function bindSnapshot(rootDir, fields, prFields) {
  const snapshot = readGovernedMarkdown(
    rootDir,
    fields.designSnapshot,
    "docs/tasks/design-reviews",
  );
  return validateSnapshotIdentity(snapshot.bytes, fields, prFields);
}

function validateSnapshotIdentity(bytes, fields, prFields = fields) {
  const computed = computeDesignDigest(bytes);
  if (!isDesignDigest(fields.designDigest) || fields.designDigest !== computed)
    throw Error("Task Design SHA-256 mismatch or invalid format.");
  if (
    prFields.designSnapshot !== fields.designSnapshot ||
    prFields.designDigest !== computed
  )
    throw Error("PR Design Snapshot / Design SHA-256 mismatch.");
  const metadata = parsePrPreflightBlock(bytes.toString("utf8"));
  if (
    metadata.failures.length ||
    metadata.fields.taskId !== fields.taskId ||
    metadata.fields.planRevision !== fields.planRevision
  )
    throw Error(
      "Snapshot Task ID / Plan revision mismatch or duplicate metadata.",
    );
  if (
    basename(fields.designSnapshot).match(/^([A-Z]+-\d+)-/)?.[1] !==
    fields.taskId
  )
    throw Error("Snapshot filename Task ID mismatch.");
  return computed;
}

export function validatePrTaskBinding(prBody, rootDir) {
  const parsed = parsePrPreflightBlock(prBody),
    failures = [...parsed.failures],
    tasks = [];
  for (const [key, label] of [
    ["taskId", "Task ID"],
    ["taskReference", "Task Reference"],
    ["planRevision", "Plan revision"],
    ["designSnapshot", "Design Snapshot"],
    ["designDigest", "Design SHA-256"],
  ]) {
    if (!parsed.fields[key])
      failures.push(`PR description is missing required '${label}'.`);
    else if (isPlaceholderValue(parsed.fields[key]))
      failures.push(`Invalid placeholder '${label}'.`);
  }
  if (parsed.fields.taskId && !/^[A-Z]+-\d+$/.test(parsed.fields.taskId))
    failures.push("Invalid Task ID format.");
  if (
    parsed.fields.planRevision &&
    !/^[A-Za-z0-9][A-Za-z0-9_.-]*$/.test(parsed.fields.planRevision)
  )
    failures.push("Invalid Plan revision format.");
  if (parsed.fields.taskReference) {
    try {
      const file = readGovernedMarkdown(
        rootDir,
        parsed.fields.taskReference,
        "docs/tasks/active",
      );
      const filenameTask = basename(parsed.fields.taskReference).match(
        /^([A-Z]+-\d+)-/,
      )?.[1];
      if (filenameTask !== parsed.fields.taskId)
        failures.push("PR Task ID mismatch with filename.");
      const taskContent = file.bytes.toString("utf8"),
        taskRecord = parseStructuredDesignRecord(taskContent);
      failures.push(...taskRecord.failures);
      if (taskRecord.fields.taskId !== parsed.fields.taskId)
        failures.push("Task ID mismatch with task design record.");
      if (taskRecord.fields.planRevision !== parsed.fields.planRevision)
        failures.push("Plan revision mismatch with task design record.");
      const designDigest = bindSnapshot(
        rootDir,
        taskRecord.fields,
        parsed.fields,
      );
      tasks.push({
        relPath: parsed.fields.taskReference,
        fullPath: file.fullPath,
        taskId: parsed.fields.taskId,
        planRevision: parsed.fields.planRevision,
        taskContent,
        taskRecord,
        designDigest,
      });
    } catch (error) {
      failures.push(
        error.code === "ENOENT"
          ? `Referenced task/snapshot file does not exist: ${error.path}`
          : error.message,
      );
    }
  }
  return {
    valid: failures.length === 0 && tasks.length === 1,
    failures,
    tasks: failures.length ? [] : tasks,
    prFields: parsed.fields,
  };
}

export async function validateCopilotInstructions(rootDir) {
  const failures = [];
  const filePath = resolve(
    rootDir,
    ".github/instructions/backend.instructions.md",
  );

  try {
    const content = await readFile(filePath, "utf8");
    const frontmatterMatch = content.match(/^---\r?\n([\s\S]*?)\r?\n---/);
    if (!frontmatterMatch) {
      failures.push(
        "backend.instructions.md is missing YAML frontmatter ('--- ... ---').",
      );
      return failures;
    }

    const frontmatter = frontmatterMatch[1];
    const applyToMatch = frontmatter.match(/applyTo:\s*["']?([^"'\r\n]+)["']?/);
    if (!applyToMatch || !applyToMatch[1].trim()) {
      failures.push(
        "backend.instructions.md frontmatter must contain a non-empty 'applyTo' glob pattern.",
      );
      return failures;
    }

    const applyToGlob = applyToMatch[1].trim();

    // Verify pattern covers API ts files and does not match web files
    const matchesApi =
      applyToGlob === "apps/api/src/**/*.ts" ||
      (applyToGlob.includes("apps/api/src") && applyToGlob.endsWith(".ts"));
    if (!matchesApi) {
      failures.push(
        `applyTo glob '${applyToGlob}' does not correctly match 'apps/api/src/**/*.ts'.`,
      );
    }
  } catch (err) {
    failures.push(`Failed to read backend.instructions.md: ${err.message}`);
  }

  return failures;
}

/**
 * Validates Agent Skills in .github/skills/ for portability, relative links, and frontmatter.
 */
export async function validateAgentSkills(rootDir) {
  const failures = [];
  const skillsDir = resolve(rootDir, ".github/skills");

  try {
    const entries = await readdir(skillsDir, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.isDirectory()) {
        const skillPath = resolve(skillsDir, entry.name, "SKILL.md");
        let content;
        try {
          content = await readFile(skillPath, "utf8");
        } catch {
          failures.push(
            `Skill directory '${entry.name}' is missing 'SKILL.md'.`,
          );
          continue;
        }

        // 1. Validate frontmatter
        const frontmatterMatch = content.match(/^---\r?\n([\s\S]*?)\r?\n---/);
        if (!frontmatterMatch) {
          failures.push(
            `Skill '${entry.name}' SKILL.md missing YAML frontmatter.`,
          );
          continue;
        }
        const fm = frontmatterMatch[1];
        if (!fm.includes("name:") || !fm.includes("description:")) {
          failures.push(
            `Skill '${entry.name}' SKILL.md frontmatter must have 'name' and 'description'.`,
          );
        }

        // 2. Reject absolute local paths and file:/// URLs
        if (content.includes("file:///") || /\[[A-Za-z]:[\\/]/.test(content)) {
          failures.push(
            `Skill '${entry.name}' contains non-portable absolute local file paths or 'file:///' URIs.`,
          );
        }

        // 3. Verify all markdown links resolve to existing files on disk
        const linkRegex = /\[[^\]]+\]\(([^)]+)\)/g;
        let match;
        const skillDir = resolve(skillsDir, entry.name);
        while ((match = linkRegex.exec(content)) !== null) {
          const href = match[1].trim();
          if (
            href.startsWith("http://") ||
            href.startsWith("https://") ||
            href.startsWith("#")
          ) {
            continue;
          }
          const targetPath = resolve(skillDir, href);
          try {
            await access(targetPath);
          } catch {
            failures.push(
              `Skill '${entry.name}' has broken relative link '${href}' resolving to missing file '${targetPath}'.`,
            );
          }
        }
      }
    }
  } catch (err) {
    failures.push(`Failed to validate agent skills: ${err.message}`);
  }

  return failures;
}

/**
 * Validates skill effectiveness fixture definitions.
 */
export function validateSkillEffectivenessFixtures() {
  const failures = [];
  if (EXPECTED_SKILL_SCENARIOS.length < 10) {
    failures.push(
      `Expected at least 10 skill effectiveness fixture scenarios, found ${EXPECTED_SKILL_SCENARIOS.length}.`,
    );
  }

  const ids = new Set();
  for (const s of EXPECTED_SKILL_SCENARIOS) {
    if (!s.id || ids.has(s.id)) {
      failures.push(`Duplicate or missing scenario ID: '${s.id}'.`);
    }
    ids.add(s.id);

    if (!s.scenario || !s.expectedDecision || !s.rule) {
      failures.push(
        `Scenario '${s.id}' is missing required specification fields.`,
      );
    }
  }

  return {
    failures,
    agentBehavioralEvaluation: "NOT RUN",
  };
}

/**
 * Scans apps/api/src for duplicate validation guards.
 */
export async function scanDuplicateGuards(rootDir) {
  const failures = [];
  const apiSrcDir = resolve(rootDir, "apps/api/src");

  async function walk(dir) {
    const entries = await readdir(dir, { withFileTypes: true });
    for (const entry of entries) {
      const fullPath = resolve(dir, entry.name);
      if (entry.isDirectory()) {
        await walk(fullPath);
      } else if (entry.isFile() && fullPath.endsWith(".ts")) {
        const content = await readFile(fullPath, "utf8");
        const fileFailures = checkDuplicateValidationGuards(fullPath, content);
        failures.push(...fileFailures);
      }
    }
  }

  try {
    await walk(apiSrcDir);
  } catch (err) {
    failures.push(`Failed to scan apps/api/src: ${err.message}`);
  }

  return failures;
}

/**
 * Main execution runner.
 */
function validateStructuralTaskFile(rootDir, ref) {
  const file = readGovernedMarkdown(rootDir, ref, "docs/tasks/active");
  const content = file.bytes.toString("utf8"),
    record = parseStructuredDesignRecord(content);
  const failures = validateTaskDesignGovernance(content, ref, {
    mode: "structural",
    taskRecord: record,
  });
  if (record.fields.designSnapshot) {
    try {
      bindSnapshot(rootDir, record.fields, record.fields);
    } catch (error) {
      failures.push(error.message);
    }
  }
  return failures;
}

function visibleTaskMarkdown(source) {
  return (
    withoutFencedCode(source)
      .replace(/<!--[\s\S]*?(?:-->|$)/g, "")
      .replace(
        /^ {0,3}<(pre|script|style|textarea)\b[^>]*>[\s\S]*?(?:<\/\1\s*>|(?![\s\S]))/gim,
        "",
      )
      // Literal declarations end at their delimiter; ordinary raw HTML blocks end at a blank line.
      .replace(/^ {0,3}<\?[\s\S]*?(?:\?>|(?![\s\S]))/gm, "")
      .replace(/^ {0,3}<!\[CDATA\[[\s\S]*?(?:\]\]>|(?![\s\S]))/gm, "")
      .replace(/^ {0,3}<![A-Z][\s\S]*?(?:>|(?![\s\S]))/gm, "")
      .replace(
        /^ {0,3}<\/?[a-z][a-z0-9-]*(?=[ \t\r/>]|$)[^\n]*(?:\n(?![ \t\r]*$)[^\n]*)*/gim,
        "",
      )
  );
}

function visibleEvidenceRows(source) {
  const lines = section(source, "Evidence").source.split("\n");
  const header = evidenceHeaderIndex(lines);
  const rows = [];
  const divider = tableCells(lines[header + 1] ?? "");
  if (
    header < 0 ||
    divider?.length !== 4 ||
    !divider.every((cell) => /^:?-{3,}:?$/.test(cell))
  )
    return rows;
  for (const line of lines.slice(header + 2)) {
    const cells = tableCells(line);
    if (cells?.length !== 4) break;
    rows.push(JSON.stringify(cells));
  }
  return rows;
}

function preservesEvidence(before, after) {
  const remaining = new Map();
  for (const row of visibleEvidenceRows(after))
    remaining.set(row, (remaining.get(row) ?? 0) + 1);
  return visibleEvidenceRows(before).every((row) => {
    const count = remaining.get(row) ?? 0;
    remaining.set(row, count - 1);
    return count > 0;
  });
}

function preservesDesign(before, after) {
  const previous = parseStructuredDesignRecord(before);
  if (!previous.exists) return true;
  const current = parseStructuredDesignRecord(after);
  return (
    !current.failures.length &&
    [
      "taskId",
      "classification",
      "reviewedBaseline",
      "planRevision",
      "designSnapshot",
      "designDigest",
    ].every((key) => previous.fields[key] === current.fields[key])
  );
}

function validateChangedEvidence(file, before, after, failures) {
  if (!preservesEvidence(before, after))
    failures.push(
      `${file}: historical Evidence rows must remain visible with their original cells and multiplicity.`,
    );
  if (section(before, "Evidence").count || section(after, "Evidence").count)
    validateEvidence(
      file,
      after,
      parseMetadata(after).get("verification")?.[0] ?? "NOT VERIFIED",
      failures,
    );
}

function retirementAuditRows(taskContent) {
  const receipt = section(
    visibleTaskMarkdown(taskContent),
    "SPIKE retirement audit",
  );
  const sourceLines = receipt.source.split("\n");
  const first = sourceLines.findIndex((line) => line.trim());
  const [heading, separator, ...lines] = sourceLines.slice(Math.max(0, first));
  const header = tableCells(heading);
  const divider = tableCells(separator ?? "");
  const expected = [
    "Completed record",
    "Retention scope",
    "Open PR bindings",
    "Historical permalink",
  ];
  if (
    receipt.count !== 1 ||
    header?.join("|") !== expected.join("|") ||
    divider?.length !== expected.length ||
    !divider.every((cell) => /^:?-{3,}:?$/.test(cell))
  )
    return undefined;
  const rows = [];
  for (const line of lines) {
    const cells = tableCells(line);
    if (cells?.length !== expected.length) break;
    rows.push(cells);
  }
  return rows;
}

function pushedRetirementAuditRows(git, baseSha, active, completed) {
  const changes = git(
    "diff",
    "--no-renames",
    "--name-status",
    "--diff-filter=AM",
    "-z",
    baseSha,
    "HEAD",
    "--",
    active,
    completed,
  ).split("\0");
  const rows = [];
  for (let index = 0; index + 1 < changes.length; index += 2) {
    const [change, file] = [changes[index], changes[index + 1]];
    if (!file.endsWith(".md")) continue;
    const mode = git(
      "ls-tree",
      "--format=%(objectmode)",
      "HEAD",
      "--",
      file,
    ).trim();
    if (mode !== "100644" && mode !== "100755") continue;
    const after = retirementAuditRows(git("show", "HEAD:" + file));
    if (!after) continue;
    // A lifecycle move carries the former active record's existing receipts.
    const previousActive = active + "/" + basename(file);
    const wasActive =
      change === "A" &&
      file.startsWith(completed + "/") &&
      git("ls-tree", "--name-only", "-z", baseSha, "--", previousActive) ===
        previousActive + "\0";
    const previous = wasActive ? previousActive : file;
    const before =
      change === "M" || wasActive
        ? (retirementAuditRows(git("show", baseSha + ":" + previous)) ?? [])
        : [];
    const previousRows = new Set(before.map((row) => JSON.stringify(row)));
    const entries = after.filter(
      (row) => !previousRows.has(JSON.stringify(row)),
    );
    if (entries.length) rows.push({ taskPath: file, entries });
  }
  return rows;
}

function recordedRetirementScope(taskPath, readGitMarkdown) {
  const task = readGitMarkdown(taskPath);
  const record = parseStructuredDesignRecord(
    visibleTaskMarkdown(task.toString("utf8")),
  );
  const fields = record.fields;
  if (
    record.failures.length ||
    !fields.taskId ||
    fields.taskId !== taskIdFromFilename(taskPath) ||
    !fields.planRevision ||
    !fields.designSnapshot?.startsWith("docs/tasks/design-reviews/")
  )
    throw Error("Invalid retirement task identity.");
  const snapshot = readGitMarkdown(fields.designSnapshot);
  validateSnapshotIdentity(snapshot, fields);
  const sectionSource = section(
    visibleTaskMarkdown(snapshot.toString("utf8")),
    "SPIKE retirement scope",
  );
  const paths = sectionSource.source
    .split("\n")
    .filter((line) => line.trim())
    .map(
      (line) =>
        /^- `(docs\/tasks\/(?:completed|design-reviews)\/[A-Z]+-\d+-[A-Za-z0-9_.-]+\.md)`$/.exec(
          line,
        )?.[1],
    );
  if (sectionSource.count !== 1 || paths.some((file) => !file))
    throw Error("Missing or malformed retirement scope in the bound snapshot.");
  return new Set(paths);
}

/** Review owns the scope and live PR dependency audit; Git proves prior closure. */
export function validateGovernedEvidenceRemovals(rootDir, baseSha, taskPath) {
  if (
    typeof baseSha !== "string" ||
    !/^[a-f0-9]{40}$/.test(baseSha) ||
    /^0{40}$/.test(baseSha)
  )
    return ["Missing or invalid governed evidence retention base SHA."];

  const active = "docs/tasks/active";
  const completed = "docs/tasks/completed";
  const snapshots = "docs/tasks/design-reviews";
  const runGit = (args, encoding) =>
    execFileSync("git", args, {
      cwd: rootDir,
      encoding,
      stdio: ["ignore", "pipe", "pipe"],
    });
  const git = (...args) => runGit(args, "utf8");
  const isRegularMarkdown = (commit, file) =>
    /^(?:100644|100755)$/.test(
      git("ls-tree", "--format=%(objectmode)", commit, "--", file).trim(),
    );
  const readGitMarkdown = (file) => {
    if (
      !/^docs\/tasks\/(?:active|completed|design-reviews)\/[A-Z]+-\d+-[A-Za-z0-9_.-]+\.md$/.test(
        file,
      ) ||
      !isRegularMarkdown("HEAD", file)
    )
      throw Error("Invalid governed Markdown Git path or file type.");
    return runGit(["show", "HEAD:" + file], "buffer");
  };
  const treeFiles = (commit, directory) =>
    git(
      "ls-tree",
      "-r",
      "-z",
      "--format=%(objectmode) %(path)",
      commit,
      "--",
      directory,
    )
      .split("\0")
      .filter((entry) => /^100(?:644|755) .+\.md$/.test(entry))
      .map((entry) => entry.slice(7));
  const isCompleted = (source) => {
    const metadata = parseMetadata(source);
    const statuses = metadata.get("status") ?? metadata.get("task") ?? [];
    return statuses.length === 1 && statuses[0] === "COMPLETED";
  };

  try {
    git("merge-base", "--is-ancestor", baseSha, "HEAD");
    const changes = git(
      "diff",
      "--no-renames",
      "--name-status",
      "--diff-filter=DMT",
      "-z",
      baseSha,
      "HEAD",
      "--",
      active,
      completed,
      snapshots,
    ).split("\0");
    const failures = [];
    const removed = [];
    for (let index = 0; index + 1 < changes.length; index += 2) {
      const [change, file] = [changes[index], changes[index + 1]];
      if (!file.endsWith(".md")) continue;
      const completedTask = file.startsWith(completed + "/");
      if (change === "M" && (file.startsWith(active + "/") || completedTask)) {
        if (
          !isRegularMarkdown(baseSha, file) ||
          !isRegularMarkdown("HEAD", file)
        ) {
          failures.push(`${file}: governed task must be regular Markdown.`);
          continue;
        }
        const before = visibleTaskMarkdown(git("show", baseSha + ":" + file));
        const after = visibleTaskMarkdown(git("show", "HEAD:" + file));
        if (completedTask) {
          const legacyWithoutStatus =
            HISTORICAL_TASKS.has(taskIdFromFilename(file)) &&
            [before, after].every((source) => {
              const metadata = parseMetadata(source);
              return !metadata.has("status") && !metadata.has("task");
            });
          if (
            (!isCompleted(after) && !legacyWithoutStatus) ||
            !preservesDesign(before, after)
          )
            failures.push(
              `${file}: preserve completed task status and design identity.`,
            );
        }
        validateChangedEvidence(file, before, after, failures);
        continue;
      }
      if (change === "M" && !file.startsWith(snapshots + "/")) continue;
      git("cat-file", "-e", baseSha + ":" + file);
      if (change === "T") {
        failures.push(
          `${file}: governed Markdown cannot change Git file type.`,
        );
      } else if (change === "M") {
        git("cat-file", "-e", "HEAD:" + file);
        failures.push(
          `${file}: immutable design snapshot cannot be modified. Add a new revision.`,
        );
      } else {
        removed.push(file);
      }
    }
    if (!removed.length) return failures;

    const baseCompleted = treeFiles(baseSha, completed);
    const candidateCompleted = new Set(treeFiles("HEAD", completed));
    for (const file of removed.filter((path) =>
      path.startsWith(active + "/"),
    )) {
      const closed = completed + "/" + basename(file);
      if (!candidateCompleted.has(closed) || baseCompleted.includes(closed)) {
        failures.push(
          `Removed active task ${file} must move to a new completed record.`,
        );
        continue;
      }
      const before = visibleTaskMarkdown(git("show", baseSha + ":" + file));
      const after = visibleTaskMarkdown(git("show", "HEAD:" + closed));
      if (!isCompleted(after) || !preservesDesign(before, after))
        failures.push(
          `Removed active task ${file} must move to a completed record with its plan and evidence intact.`,
        );
      validateChangedEvidence(closed, before, after, failures);
    }

    const retirements = removed.filter(
      (path) => !path.startsWith(active + "/"),
    );
    if (!retirements.length) return failures;

    const removedSnapshots = new Set(
      retirements.filter((path) => path.startsWith(snapshots + "/")),
    );
    if (removedSnapshots.size) {
      for (const file of treeFiles("HEAD", active)) {
        const record = parseStructuredDesignRecord(
          withoutFencedCode(git("show", "HEAD:" + file)),
        );
        if (removedSnapshots.has(record.fields.designSnapshot))
          failures.push(
            `${file}: active task references removed design snapshot ${record.fields.designSnapshot}.`,
          );
      }
    }

    const suppliers =
      taskPath === undefined
        ? pushedRetirementAuditRows(git, baseSha, active, completed)
        : [
            {
              taskPath,
              entries:
                retirementAuditRows(
                  readGitMarkdown(taskPath).toString("utf8"),
                ) ?? [],
            },
          ];
    if (!suppliers.some(({ entries }) => entries.length)) {
      failures.push(
        "Governed evidence removals require a canonical SPIKE retirement audit table.",
      );
      return failures;
    }

    const taskIds = new Set(retirements.map(taskIdFromFilename));
    for (const taskId of taskIds) {
      const candidates = baseCompleted.filter(
        (path) => taskIdFromFilename(path) === taskId,
      );
      const [priorPath] = candidates;
      if (!taskId || candidates.length !== 1) {
        failures.push(
          `${taskId ?? "Unknown task"}: retirement requires one completed SPIKE record on the PR base.`,
        );
        continue;
      }
      const prior = visibleTaskMarkdown(git("show", baseSha + ":" + priorPath));
      const record = parseStructuredDesignRecord(prior);
      if (
        !isCompleted(prior) ||
        record.failures.length ||
        record.fields.taskId !== taskId ||
        record.fields.classification !== "SPIKE"
      ) {
        failures.push(
          `${priorPath}: retirement applies only to a completed SPIKE on the PR base.`,
        );
        continue;
      }
      const audited = [];
      for (const supplier of suppliers) {
        const matching = supplier.entries.filter(
          ([file]) => file.replace(/^`([^`]+)`$/, "$1") === priorPath,
        );
        if (!matching.length) continue;
        try {
          const scope = recordedRetirementScope(
            supplier.taskPath,
            readGitMarkdown,
          );
          const removedForTask = retirements.filter(
            (file) => taskIdFromFilename(file) === taskId,
          );
          if (
            !scope.has(priorPath) ||
            !removedForTask.every((file) => scope.has(file))
          )
            throw Error(
              "Bound retirement scope does not cover the deleted paths.",
            );
          audited.push(...matching);
        } catch (error) {
          failures.push(
            `${supplier.taskPath}: cannot authorize retirement scope for ${priorPath}. ${error.message}`,
          );
        }
      }
      if (audited.length !== 1 || audited[0].length !== 4) {
        failures.push(
          `${priorPath}: missing or ambiguous SPIKE retirement audit row.`,
        );
        continue;
      }
      const [, scope, bindings, permalink] = audited[0];
      if (scope !== "ORDINARY SPIKE")
        failures.push(`${priorPath}: Retention scope must be ORDINARY SPIKE.`);
      if (bindings !== "NONE")
        failures.push(
          `${priorPath}: Open PR bindings must be audited as NONE.`,
        );
      if (
        !/^https:\/\/github\.com\/dinhphuquy2k1\/nexora\/(?:pull\/[1-9][0-9]*|commit\/[a-f0-9]{40})$/.test(
          permalink,
        )
      )
        failures.push(`${priorPath}: missing or invalid historical permalink.`);
    }
    return failures;
  } catch {
    return [
      "Could not verify governed evidence changes against the retention base. Fetch the correct base and test checkout.",
    ];
  }
}

export async function runPreflightCheck(rootDir, options = {}) {
  console.log(
    "Running Nexora Preflight Policy, Governance & Duplication Check...\n",
  );

  const duplicateFailures = await scanDuplicateGuards(rootDir);
  const copilotFailures = await validateCopilotInstructions(rootDir);
  const skillFailures = await validateAgentSkills(rootDir);
  const fixtureResult = validateSkillEffectivenessFixtures();

  const taskFailures = [];

  const isCi =
    options.isCi !== undefined
      ? options.isCi
      : Boolean(
          process.env.CI === "true" || process.env.GITHUB_ACTIONS === "true",
        );

  const eventName =
    options.eventName ||
    process.env.GITHUB_EVENT_NAME ||
    (options.prBody ? "pull_request" : undefined);

  const expectedRepo = options.expectedRepo || "dinhphuquy2k1/nexora";
  const hasExplicitEvent = Object.hasOwn(options, "eventPayload");
  let event = options.eventPayload;
  if (
    isCi &&
    !hasExplicitEvent &&
    process.env.GITHUB_EVENT_PATH &&
    (eventName === "pull_request" || eventName === "push")
  ) {
    try {
      const raw = await readFile(process.env.GITHUB_EVENT_PATH, "utf8");
      event = JSON.parse(raw);
    } catch (err) {
      taskFailures.push(
        `Missing or invalid GITHUB_EVENT_PATH payload: ${err.message}`,
      );
    }
  }

  if (isCi && eventName === "pull_request") {
    // Mode A: GitHub pull_request CI mode
    console.log(
      "GitHub pull_request CI mode: verifying PR event and task binding...",
    );

    if (!event) {
      taskFailures.push(
        "Missing GitHub event payload in pull_request CI mode.",
      );
    } else {
      if (!event.pull_request) {
        taskFailures.push(
          "Event payload does not contain a 'pull_request' object.",
        );
      }

      const actualRepo =
        event.repository?.full_name || process.env.GITHUB_REPOSITORY;
      if (actualRepo && actualRepo !== expectedRepo) {
        taskFailures.push(
          `Event repository mismatch: expected '${expectedRepo}', got '${actualRepo}'.`,
        );
      }

      const prNumber = options.prNumber || event.pull_request?.number;
      if (!prNumber || typeof prNumber !== "number" || prNumber <= 0) {
        taskFailures.push(
          "Missing or invalid PR number in pull_request event payload.",
        );
      }

      const prBody =
        options.prBody !== undefined
          ? options.prBody
          : event.pull_request?.body;
      if (!prBody || typeof prBody !== "string" || !prBody.trim()) {
        taskFailures.push(
          "PR description/body is empty or missing in pull_request event.",
        );
      } else {
        const binding = validatePrTaskBinding(prBody, rootDir);
        if (!binding.valid) {
          taskFailures.push(...binding.failures);
        } else {
          for (const task of binding.tasks) {
            try {
              const content = task.taskContent;
              taskFailures.push(
                ...validateGovernedEvidenceRemovals(
                  rootDir,
                  event.pull_request?.base?.sha,
                  task.relPath,
                ),
              );
              const govFailures = validateTaskDesignGovernance(
                content,
                task.relPath,
                {
                  mode: "implementation",
                  isPrBinding: true,
                  taskRecord: task.taskRecord,
                },
              );
              for (const gf of govFailures) {
                taskFailures.push(`${task.relPath}: ${gf}`);
              }

              // Plan, reuse and immutable snapshot binding are sufficient.
              // No GitHub owner approval/comment is required for implementation.
            } catch (err) {
              taskFailures.push(
                `Failed to read referenced task '${task.relPath}': ${err.message}`,
              );
            }
          }
        }
      }
    }
  } else if (isCi && eventName === "push") {
    // Mode B: GitHub push to main CI mode
    console.log(
      "GitHub push CI mode: verifying main range and active tasks...",
    );
    if (
      event?.repository?.full_name !== expectedRepo ||
      event?.ref !== "refs/heads/main" ||
      (process.env.GITHUB_REPOSITORY &&
        process.env.GITHUB_REPOSITORY !== expectedRepo)
    ) {
      taskFailures.push("Missing or invalid GitHub main push event identity.");
    } else {
      try {
        const checkout = execFileSync(
          "git",
          ["rev-parse", "--verify", "HEAD"],
          {
            cwd: rootDir,
            encoding: "utf8",
            stdio: ["ignore", "pipe", "pipe"],
          },
        ).trim();
        if (event.after !== checkout) {
          taskFailures.push(
            "GitHub push checkout does not match the event after SHA.",
          );
        } else {
          taskFailures.push(
            ...validateGovernedEvidenceRemovals(rootDir, event.before),
          );
        }
      } catch {
        taskFailures.push("Could not verify GitHub push checkout identity.");
      }
    }
    const activeTasksDir = resolve(rootDir, "docs/tasks/active");
    try {
      const entries = await readdir(activeTasksDir, { withFileTypes: true });
      for (const entry of entries) {
        if (entry.isFile() && entry.name.endsWith(".md")) {
          const failures = validateStructuralTaskFile(
            rootDir,
            "docs/tasks/active/" + entry.name,
          );
          for (const f of failures) {
            taskFailures.push(`${entry.name}: ${f}`);
          }
        }
      }
    } catch (err) {
      taskFailures.push(
        `Failed to read active tasks directory: ${err.message}`,
      );
    }
  } else {
    // Mode C: Local invocation mode
    if (options.prBody) {
      console.log(
        "Local/static mode: checking PR-to-Task binding from provided PR body...",
      );
      const binding = validatePrTaskBinding(options.prBody, rootDir);
      if (!binding.valid) {
        taskFailures.push(...binding.failures);
      } else {
        for (const task of binding.tasks) {
          try {
            const content = task.taskContent;
            const govFailures = validateTaskDesignGovernance(
              content,
              task.relPath,
              { mode: "structural", taskRecord: task.taskRecord },
            );
            for (const gf of govFailures) {
              taskFailures.push(`${task.relPath}: ${gf}`);
            }
          } catch (err) {
            taskFailures.push(
              `Failed to read referenced task '${task.relPath}': ${err.message}`,
            );
          }
        }
        console.log(
          "  ℹ Local/static mode: PR-to-task plan/snapshot binding validated.",
        );
      }
    } else {
      console.log(
        "Local/static mode: scanning active tasks in docs/tasks/active/...",
      );
      const activeTasksDir = resolve(rootDir, "docs/tasks/active");
      try {
        const entries = await readdir(activeTasksDir, { withFileTypes: true });
        for (const entry of entries) {
          if (entry.isFile() && entry.name.endsWith(".md")) {
            const failures = validateStructuralTaskFile(
              rootDir,
              "docs/tasks/active/" + entry.name,
            );
            for (const f of failures) {
              taskFailures.push(`${entry.name}: ${f}`);
            }
          }
        }
        console.log(
          "  ℹ Local/static mode: active tasks scanned structurally.",
        );
      } catch (err) {
        taskFailures.push(
          `Failed to read active tasks directory: ${err.message}`,
        );
      }
    }
  }

  const allFailures = [
    ...duplicateFailures,
    ...copilotFailures,
    ...skillFailures,
    ...fixtureResult.failures,
    ...taskFailures,
  ];

  console.log(
    `Agent behavioral evaluation: ${fixtureResult.agentBehavioralEvaluation}`,
  );

  if (allFailures.length > 0) {
    console.error("\n❌ Preflight policy violations detected:");
    for (const failure of allFailures) {
      console.error(`  - ${failure}`);
    }
    return { success: false, failures: allFailures };
  }

  console.log(
    "\n✅ All preflight governance, task design reviews, and duplication guards passed.",
  );
  return { success: true, failures: [] };
}

// CLI entry point
const isDirectCall =
  process.argv[1] &&
  fileURLToPath(import.meta.url).replace(/\\/g, "/") ===
    process.argv[1].replace(/\\/g, "/");

if (isDirectCall) {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
  const result = await runPreflightCheck(root);
  if (!result.success) {
    process.exit(1);
  }
}
