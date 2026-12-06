import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  statSync,
  writeFileSync,
  copyFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import {
  EXPECTED_BUILD_COMMAND,
  EXPECTED_FIXTURE_ENTRY,
  readGitSourceIdentity,
  sha256File,
} from "./customer-assignment-modal-checks.mjs";

const scriptsDir = dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = resolve(scriptsDir, "..");

export function assertSafeArtifactTarget(
  targetPath,
  artifactsRoot = resolve(REPO_ROOT, "artifacts"),
) {
  const normalizedTarget = resolve(targetPath);
  const normalizedRoot = resolve(artifactsRoot);

  if (existsSync(normalizedRoot)) {
    const rootStat = lstatSync(normalizedRoot);
    assert.equal(
      rootStat.isSymbolicLink(),
      false,
      `Artifacts root must not be a symlink: ${normalizedRoot}`,
    );
    assert.equal(
      rootStat.isDirectory(),
      true,
      `Artifacts root must be a directory: ${normalizedRoot}`,
    );
  }

  const rel = relative(normalizedRoot, normalizedTarget);
  assert.ok(
    rel.length > 0 &&
      rel !== "." &&
      rel !== ".." &&
      !rel.startsWith(`..${sep}`) &&
      !isAbsolute(rel),
    `Artifact target must stay inside ${normalizedRoot}: ${normalizedTarget}`,
  );

  let cursor = normalizedRoot;
  for (const part of rel.split(sep)) {
    cursor = join(cursor, part);
    if (existsSync(cursor)) {
      const stat = lstatSync(cursor);
      assert.equal(
        stat.isSymbolicLink(),
        false,
        `Artifact path must not traverse symlinks/junctions: ${cursor}`,
      );
    }
  }

  if (existsSync(normalizedRoot)) {
    const realRoot = realpathSync(normalizedRoot);
    if (existsSync(dirname(normalizedTarget))) {
      const realParent = realpathSync(dirname(normalizedTarget));
      const parentRel = relative(realRoot, realParent);
      assert.ok(
        parentRel === "" ||
          (parentRel !== ".." &&
            !parentRel.startsWith(`..${sep}`) &&
            !isAbsolute(parentRel)),
        `Physical parent outside artifacts root: ${realParent}`,
      );
    }
  }
}

export function createBuildProvenanceRecord({
  sourceIdentity,
  buildStartedAt,
  buildCompletedAt,
  bundleSha256,
  htmlSha256,
  fontSha256,
}) {
  return {
    schemaVersion: 1,
    verificationMode: "FINAL_DELIVERY",
    sourceCommit: sourceIdentity.sourceCommit,
    sourceTree: sourceIdentity.sourceTree,
    dirtyWorktree: false,
    buildStartedAt,
    buildCompletedAt,
    fixtureEntry: EXPECTED_FIXTURE_ENTRY,
    buildCommand: EXPECTED_BUILD_COMMAND,
    bundleSha256,
    htmlSha256,
    fontSha256,
  };
}

function listArchiveEntries(archivePath) {
  if (process.platform === "win32") {
    const out = execFileSync(
      "powershell.exe",
      [
        "-NoProfile",
        "-NonInteractive",
        "-Command",
        "Add-Type -AssemblyName System.IO.Compression.FileSystem; $zip = [System.IO.Compression.ZipFile]::OpenRead($env:NEXORA_ARCHIVE_PATH); try { $zip.Entries | ForEach-Object { $_.FullName } } finally { $zip.Dispose() }",
      ],
      {
        encoding: "utf8",
        env: { ...process.env, NEXORA_ARCHIVE_PATH: archivePath },
      },
    );
    return out
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);
  }

  try {
    const out = execFileSync("unzip", ["-Z1", archivePath], {
      encoding: "utf8",
    });
    return out
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);
  } catch {
    const out = execFileSync(
      "python3",
      [
        "-c",
        "import os, zipfile; z=zipfile.ZipFile(os.environ['NEXORA_ARCHIVE_PATH']); print('\\n'.join(z.namelist()))",
      ],
      {
        encoding: "utf8",
        env: { ...process.env, NEXORA_ARCHIVE_PATH: archivePath },
      },
    );
    return out
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);
  }
}

function buildZipFromDirectory(stagingDir, archivePath) {
  if (process.platform === "win32") {
    execFileSync(
      "powershell.exe",
      [
        "-NoProfile",
        "-NonInteractive",
        "-Command",
        "Add-Type -AssemblyName System.IO.Compression.FileSystem; $root = (Resolve-Path $env:NEXORA_STAGING_DIR).Path; $zip = [System.IO.Compression.ZipFile]::Open($env:NEXORA_ARCHIVE_PATH, 'Create'); try { Get-ChildItem -Path $root -Recurse -File | Sort-Object FullName | ForEach-Object { $rel = $_.FullName.Substring($root.Length).TrimStart('\\','/').Replace('\\','/'); [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip, $_.FullName, $rel, [System.IO.Compression.CompressionLevel]::Optimal) | Out-Null } } finally { $zip.Dispose() }",
      ],
      {
        stdio: "inherit",
        env: {
          ...process.env,
          NEXORA_STAGING_DIR: stagingDir,
          NEXORA_ARCHIVE_PATH: archivePath,
        },
      },
    );
    return;
  }

  try {
    execFileSync("zip", ["-rq", archivePath, "."], {
      cwd: stagingDir,
      stdio: "inherit",
    });
  } catch {
    execFileSync(
      "python3",
      [
        "-c",
        "import os, pathlib, zipfile; root=pathlib.Path(os.environ['NEXORA_STAGING_DIR']); z=zipfile.ZipFile(os.environ['NEXORA_ARCHIVE_PATH'],'w',zipfile.ZIP_DEFLATED);\nfor p in sorted(root.rglob('*')):\n  if p.is_file(): z.write(p, p.relative_to(root).as_posix())\nz.close()",
      ],
      {
        stdio: "inherit",
        env: {
          ...process.env,
          NEXORA_STAGING_DIR: stagingDir,
          NEXORA_ARCHIVE_PATH: archivePath,
        },
      },
    );
  }
}

export async function createEvidenceArchive({
  outputDir,
  archivePath,
  evidence,
  expectedProvenance,
}) {
  for (const requiredFile of [
    "evidence.json",
    "build-provenance.json",
    "acceptance-matrix.md",
  ]) {
    const abs = resolve(outputDir, requiredFile);
    assert.equal(
      existsSync(abs) && statSync(abs).size > 0,
      true,
      `Missing or empty required evidence file: ${abs}`,
    );
  }

  const diskPngs = readdirSync(outputDir)
    .filter((entry) => /\.png$/i.test(entry))
    .sort();
  const recordedPngs = [...(evidence.screenshots ?? [])].sort();
  assert.ok(recordedPngs.length > 0, "At least one screenshot is required");
  assert.deepEqual(
    diskPngs,
    recordedPngs,
    "Generated PNG files on disk must match evidence.screenshots exactly",
  );
  assert.equal(
    evidence.provenance?.testedCommitHead,
    expectedProvenance.sourceCommit,
    "Evidence testedCommitHead mismatch",
  );
  assert.equal(
    evidence.provenance?.testedCommitTree,
    expectedProvenance.sourceTree,
    "Evidence testedCommitTree mismatch",
  );
  assert.equal(
    evidence.provenance?.buildProvenance?.bundleSha256,
    expectedProvenance.bundleSha256,
    "Evidence embedded bundleSha256 mismatch",
  );

  const stagingDir = mkdtempSync(join(tmpdir(), "nexora-task01-evidence-"));
  try {
    copyFileSync(
      resolve(outputDir, "evidence.json"),
      resolve(stagingDir, "evidence.json"),
    );
    copyFileSync(
      resolve(outputDir, "build-provenance.json"),
      resolve(stagingDir, "build-provenance.json"),
    );
    copyFileSync(
      resolve(outputDir, "acceptance-matrix.md"),
      resolve(stagingDir, "acceptance-matrix.md"),
    );
    const screenshotsDir = resolve(stagingDir, "screenshots");
    mkdirSync(screenshotsDir, { recursive: true });
    for (const file of recordedPngs) {
      const src = resolve(outputDir, file);
      assert.ok(statSync(src).size > 0, `Screenshot file is empty: ${src}`);
      copyFileSync(src, resolve(screenshotsDir, file));
    }

    rmSync(archivePath, { force: true });
    buildZipFromDirectory(stagingDir, archivePath);
  } finally {
    rmSync(stagingDir, { recursive: true, force: true });
  }

  assert.equal(
    existsSync(archivePath),
    true,
    `Archive was not created at ${archivePath}`,
  );
  const entries = new Set(listArchiveEntries(archivePath));
  const expectedEntries = [
    "evidence.json",
    "build-provenance.json",
    "acceptance-matrix.md",
    ...recordedPngs.map((file) => `screenshots/${file}`),
  ];
  for (const expectedEntry of expectedEntries) {
    assert.equal(
      entries.has(expectedEntry),
      true,
      `Archive is missing required entry: ${expectedEntry}`,
    );
  }

  return {
    archivePath,
    archiveBytes: statSync(archivePath).size,
    archiveSha256: await sha256File(archivePath),
    entryCount: entries.size,
  };
}

export async function runCustomerAssignmentModalSuite(root = REPO_ROOT) {
  const artifactsRoot = resolve(root, "artifacts");
  const fixtureEntry = resolve(root, EXPECTED_FIXTURE_ENTRY);
  const bundleDir = resolve(
    root,
    "artifacts/customer-assignment-modal-fixture",
  );
  const outputDir = resolve(root, "artifacts/customer-assignment-modal");
  const fontPath = resolve(root, "apps/web/assets/fonts/InterVariable.woff2");
  const archivePath = resolve(
    root,
    "artifacts/customer-assignment-modal-task01-evidence.zip",
  );

  const sourceBeforeBuild = readGitSourceIdentity(root);
  assert.equal(
    sourceBeforeBuild.dirtyWorktree,
    false,
    "Final assignment verification requires a clean working tree",
  );

  for (const target of [bundleDir, outputDir, archivePath]) {
    assertSafeArtifactTarget(target, artifactsRoot);
    rmSync(target, { recursive: true, force: true });
  }
  mkdirSync(bundleDir, { recursive: true });
  mkdirSync(outputDir, { recursive: true });

  const buildStartedAt = new Date().toISOString();
  execFileSync(
    process.execPath,
    [
      resolve(root, "scripts/build-retail-fixture.mjs"),
      bundleDir,
      fixtureEntry,
    ],
    {
      cwd: root,
      stdio: "inherit",
      env: process.env,
    },
  );
  const buildCompletedAt = new Date().toISOString();

  const sourceAfterBuild = readGitSourceIdentity(root);
  assert.deepEqual(
    sourceAfterBuild,
    sourceBeforeBuild,
    "Source identity changed while building the fixture",
  );

  const provenance = createBuildProvenanceRecord({
    sourceIdentity: sourceBeforeBuild,
    buildStartedAt,
    buildCompletedAt,
    bundleSha256: await sha256File(resolve(bundleDir, "bundle.js")),
    htmlSha256: await sha256File(resolve(bundleDir, "index.html")),
    fontSha256: await sha256File(fontPath),
  });
  const provenancePath = resolve(outputDir, "build-provenance.json");
  writeFileSync(provenancePath, `${JSON.stringify(provenance, null, 2)}\n`);

  execFileSync(
    process.execPath,
    [
      resolve(root, "scripts/customer-assignment-modal-checks.mjs"),
      bundleDir,
      outputDir,
    ],
    {
      cwd: root,
      stdio: "inherit",
      env: process.env,
    },
  );

  const sourceAfterVerification = readGitSourceIdentity(root);
  assert.deepEqual(
    sourceAfterVerification,
    sourceBeforeBuild,
    "Source identity changed during verification",
  );

  const evidence = JSON.parse(
    readFileSync(resolve(outputDir, "evidence.json"), "utf8"),
  );
  const archiveInfo = await createEvidenceArchive({
    outputDir,
    archivePath,
    evidence,
    expectedProvenance: provenance,
  });

  console.log(
    "CUSTOMER_ASSIGNMENT_MODAL_RUNNER_PASS",
    JSON.stringify({
      sourceCommit: sourceBeforeBuild.sourceCommit,
      sourceTree: sourceBeforeBuild.sourceTree,
      dirtyWorktree: false,
      bundleSha256: provenance.bundleSha256,
      htmlSha256: provenance.htmlSha256,
      fontSha256: provenance.fontSha256,
      screenshotCount: evidence.screenshots.length,
      archivePath: relative(root, archiveInfo.archivePath).replaceAll(
        "\\",
        "/",
      ),
      archiveBytes: archiveInfo.archiveBytes,
      archiveSha256: archiveInfo.archiveSha256,
      localEvidence: "PASS",
      remoteEvidenceDelivery: "BLOCKED",
      ownerVisualReview: "PENDING",
    }),
  );
}

const isMainModule =
  Boolean(process.argv[1]) &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMainModule) {
  await runCustomerAssignmentModalSuite();
}
