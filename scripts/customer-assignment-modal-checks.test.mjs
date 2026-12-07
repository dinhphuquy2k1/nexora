import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  EXPECTED_BUILD_COMMAND,
  EXPECTED_FIXTURE_ENTRY,
  createAcceptanceRecorder,
  sha256File,
  validateBuildProvenance,
} from "./customer-assignment-modal-checks.mjs";
import {
  assertSafeArtifactTarget,
  createBuildProvenanceRecord,
  runCustomerAssignmentModalSuite,
} from "./run-customer-assignment-modal-checks.mjs";

const COMMIT_A = "1".repeat(40);
const COMMIT_B = "2".repeat(40);
const TREE_A = "a".repeat(40);
const TREE_B = "b".repeat(40);

async function setupIsolatedProvenanceFixture() {
  const dir = mkdtempSync(join(tmpdir(), "nexora-prov-test-"));
  const bundleDir = join(dir, "bundle");
  const outputDir = join(dir, "output");
  mkdirSync(bundleDir, { recursive: true });
  mkdirSync(outputDir, { recursive: true });

  const bundlePath = join(bundleDir, "bundle.js");
  const htmlPath = join(bundleDir, "index.html");
  const fontPath = join(dir, "InterVariable.woff2");
  const provenancePath = join(outputDir, "build-provenance.json");

  writeFileSync(bundlePath, "console.log('fixture bundle');\n");
  writeFileSync(htmlPath, "<!doctype html><div id='fixture-root'></div>\n");
  writeFileSync(fontPath, "mock-woff2-binary-bytes");

  const gitIdentity = {
    sourceCommit: COMMIT_A,
    sourceTree: TREE_A,
    dirtyWorktree: false,
  };
  const validProvenance = createBuildProvenanceRecord({
    sourceIdentity: gitIdentity,
    buildStartedAt: "2026-12-06T05:00:00.000Z",
    buildCompletedAt: "2026-12-06T05:00:05.000Z",
    bundleSha256: await sha256File(bundlePath),
    htmlSha256: await sha256File(htmlPath),
    fontSha256: await sha256File(fontPath),
  });
  writeFileSync(provenancePath, JSON.stringify(validProvenance, null, 2));

  return {
    dir,
    bundleDir,
    fontPath,
    provenancePath,
    gitIdentity,
    validProvenance,
    cleanup: () => rmSync(dir, { recursive: true, force: true }),
  };
}

test("V3-F02: validateBuildProvenance accepts a valid clean build and rejects all tampered/incomplete cases", async () => {
  // 1. Valid clean build -> PASS
  {
    const fx = await setupIsolatedProvenanceFixture();
    try {
      const result = await validateBuildProvenance({
        provenancePath: fx.provenancePath,
        bundleDir: fx.bundleDir,
        fontPath: fx.fontPath,
        gitIdentity: fx.gitIdentity,
        expectedFixtureEntry: EXPECTED_FIXTURE_ENTRY,
        expectedBuildCommand: EXPECTED_BUILD_COMMAND,
      });
      assert.equal(result.buildProvenance.sourceCommit, COMMIT_A);
      assert.equal(result.buildProvenance.dirtyWorktree, false);
    } finally {
      fx.cleanup();
    }
  }

  // 2. Missing provenance -> FAIL
  {
    const fx = await setupIsolatedProvenanceFixture();
    try {
      rmSync(fx.provenancePath);
      await assert.rejects(
        () =>
          validateBuildProvenance({
            provenancePath: fx.provenancePath,
            bundleDir: fx.bundleDir,
            fontPath: fx.fontPath,
            gitIdentity: fx.gitIdentity,
          }),
        /Missing .*build-provenance\.json/,
      );
    } finally {
      fx.cleanup();
    }
  }

  // 3. Malformed provenance JSON -> FAIL
  {
    const fx = await setupIsolatedProvenanceFixture();
    try {
      writeFileSync(fx.provenancePath, "{ malformed json");
      await assert.rejects(
        () =>
          validateBuildProvenance({
            provenancePath: fx.provenancePath,
            bundleDir: fx.bundleDir,
            fontPath: fx.fontPath,
            gitIdentity: fx.gitIdentity,
          }),
        /Malformed JSON/,
      );
    } finally {
      fx.cleanup();
    }
  }

  // 4. Source commit mismatch -> FAIL
  {
    const fx = await setupIsolatedProvenanceFixture();
    try {
      writeFileSync(
        fx.provenancePath,
        JSON.stringify({ ...fx.validProvenance, sourceCommit: COMMIT_B }),
      );
      await assert.rejects(
        () =>
          validateBuildProvenance({
            provenancePath: fx.provenancePath,
            bundleDir: fx.bundleDir,
            fontPath: fx.fontPath,
            gitIdentity: fx.gitIdentity,
          }),
        /sourceCommit/,
      );
    } finally {
      fx.cleanup();
    }
  }

  // 5. Source tree mismatch -> FAIL
  {
    const fx = await setupIsolatedProvenanceFixture();
    try {
      writeFileSync(
        fx.provenancePath,
        JSON.stringify({ ...fx.validProvenance, sourceTree: TREE_B }),
      );
      await assert.rejects(
        () =>
          validateBuildProvenance({
            provenancePath: fx.provenancePath,
            bundleDir: fx.bundleDir,
            fontPath: fx.fontPath,
            gitIdentity: fx.gitIdentity,
          }),
        /sourceTree/,
      );
    } finally {
      fx.cleanup();
    }
  }

  // 6. Dirty live source -> FAIL
  {
    const fx = await setupIsolatedProvenanceFixture();
    try {
      await assert.rejects(
        () =>
          validateBuildProvenance({
            provenancePath: fx.provenancePath,
            bundleDir: fx.bundleDir,
            fontPath: fx.fontPath,
            gitIdentity: { ...fx.gitIdentity, dirtyWorktree: true },
          }),
        /working tree must be clean/i,
      );
    } finally {
      fx.cleanup();
    }
  }

  // 7. Provenance marks dirtyWorktree=true -> FAIL
  {
    const fx = await setupIsolatedProvenanceFixture();
    try {
      writeFileSync(
        fx.provenancePath,
        JSON.stringify({ ...fx.validProvenance, dirtyWorktree: true }),
      );
      await assert.rejects(
        () =>
          validateBuildProvenance({
            provenancePath: fx.provenancePath,
            bundleDir: fx.bundleDir,
            fontPath: fx.fontPath,
            gitIdentity: fx.gitIdentity,
          }),
        /dirtyWorktree/,
      );
    } finally {
      fx.cleanup();
    }
  }

  // 8. Bundle digest mismatch -> FAIL
  {
    const fx = await setupIsolatedProvenanceFixture();
    try {
      writeFileSync(
        join(fx.bundleDir, "bundle.js"),
        "console.log('tampered');\n",
      );
      await assert.rejects(
        () =>
          validateBuildProvenance({
            provenancePath: fx.provenancePath,
            bundleDir: fx.bundleDir,
            fontPath: fx.fontPath,
            gitIdentity: fx.gitIdentity,
          }),
        /bundle digest mismatch/i,
      );
    } finally {
      fx.cleanup();
    }
  }

  // 9. HTML digest mismatch -> FAIL
  {
    const fx = await setupIsolatedProvenanceFixture();
    try {
      writeFileSync(
        join(fx.bundleDir, "index.html"),
        "<!doctype html><div>tampered</div>",
      );
      await assert.rejects(
        () =>
          validateBuildProvenance({
            provenancePath: fx.provenancePath,
            bundleDir: fx.bundleDir,
            fontPath: fx.fontPath,
            gitIdentity: fx.gitIdentity,
          }),
        /HTML digest mismatch/i,
      );
    } finally {
      fx.cleanup();
    }
  }

  // 10. Font digest mismatch -> FAIL
  {
    const fx = await setupIsolatedProvenanceFixture();
    try {
      writeFileSync(fx.fontPath, "tampered-font-bytes");
      await assert.rejects(
        () =>
          validateBuildProvenance({
            provenancePath: fx.provenancePath,
            bundleDir: fx.bundleDir,
            fontPath: fx.fontPath,
            gitIdentity: fx.gitIdentity,
          }),
        /font digest mismatch/i,
      );
    } finally {
      fx.cleanup();
    }
  }

  // 11. Missing required digest -> FAIL
  {
    const fx = await setupIsolatedProvenanceFixture();
    try {
      const incomplete = { ...fx.validProvenance };
      delete incomplete.fontSha256;
      writeFileSync(fx.provenancePath, JSON.stringify(incomplete));
      await assert.rejects(
        () =>
          validateBuildProvenance({
            provenancePath: fx.provenancePath,
            bundleDir: fx.bundleDir,
            fontPath: fx.fontPath,
            gitIdentity: fx.gitIdentity,
          }),
        /missing valid SHA-256 digest: fontSha256/i,
      );
    } finally {
      fx.cleanup();
    }
  }

  // Extra timestamp & mode hardening
  {
    const fx = await setupIsolatedProvenanceFixture();
    try {
      writeFileSync(
        fx.provenancePath,
        JSON.stringify({
          ...fx.validProvenance,
          buildCompletedAt: "2026-12-06T04:59:59.000Z",
        }),
      );
      await assert.rejects(
        () =>
          validateBuildProvenance({
            provenancePath: fx.provenancePath,
            bundleDir: fx.bundleDir,
            fontPath: fx.fontPath,
            gitIdentity: fx.gitIdentity,
          }),
        /buildCompletedAt/,
      );
    } finally {
      fx.cleanup();
    }
  }
});

test("V3-F05: createAcceptanceRecorder rejects duplicate IDs including FAIL-to-PASS overwrites", () => {
  const evidence = { acceptance: {} };
  const recordAcceptance = createAcceptanceRecorder(evidence);

  recordAcceptance("A", "FAIL", "BROWSER_ASSERTION", "Initial failure");
  assert.throws(
    () =>
      recordAcceptance("A", "PASS", "BROWSER_ASSERTION", "Attempt overwrite"),
    /Duplicate acceptance evidence: A/,
  );
  assert.equal(evidence.acceptance.A.status, "FAIL");

  recordAcceptance("B", "PASS", "BROWSER_ASSERTION", "Distinct ID succeeds");
  assert.equal(Object.keys(evidence.acceptance).length, 2);
});

test("V3-F01: canonical runner enforces clean working tree and safe artifact bounds", async () => {
  const artifactsRoot = join(tmpdir(), "nexora-safe-root");
  assert.doesNotThrow(() =>
    assertSafeArtifactTarget(join(artifactsRoot, "suite-dir"), artifactsRoot),
  );
  assert.throws(
    () => assertSafeArtifactTarget(artifactsRoot, artifactsRoot),
    /must stay inside/,
  );
  assert.throws(
    () =>
      assertSafeArtifactTarget(
        join(artifactsRoot, "..", "outside"),
        artifactsRoot,
      ),
    /must stay inside/,
  );

  const dirtyRepo = mkdtempSync(join(tmpdir(), "nexora-dirty-runner-"));
  try {
    execFileSync("git", ["init"], { cwd: dirtyRepo, stdio: "ignore" });
    execFileSync("git", ["config", "user.email", "test@nexora.local"], {
      cwd: dirtyRepo,
      stdio: "ignore",
    });
    execFileSync("git", ["config", "user.name", "Test"], {
      cwd: dirtyRepo,
      stdio: "ignore",
    });
    writeFileSync(join(dirtyRepo, "README.md"), "clean");
    execFileSync("git", ["add", "README.md"], {
      cwd: dirtyRepo,
      stdio: "ignore",
    });
    execFileSync("git", ["commit", "-m", "init"], {
      cwd: dirtyRepo,
      stdio: "ignore",
    });
    writeFileSync(join(dirtyRepo, "README.md"), "dirty");

    await assert.rejects(
      () => runCustomerAssignmentModalSuite(dirtyRepo),
      /clean working tree/i,
    );
  } finally {
    rmSync(dirtyRepo, { recursive: true, force: true });
  }
});
