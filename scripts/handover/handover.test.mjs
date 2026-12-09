// SV-C23 / DEC-024 / DEC-037: the generated hand-over bundle (handover/ is a build output: run after `pnpm build`). Run: node --test scripts/handover/*.test.mjs
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { atomicDir } from "../atomic-dir.mjs";
import { buildBundle, contentHash, contractVersionOf } from "./bundle.mjs";
import { MERGE_CHECKS, MESSAGE_CHECKS, TREE_CHECKS } from "./bundle-readme.mjs";
import { bundleValidator } from "./bundle-validator.mjs";
import { runCases } from "./run-cases.mjs";
import { registerA4fTests } from "./handover-a4f.test.mjs";

const root = fileURLToPath(new URL("../..", import.meta.url));
registerA4fTests();
const readJson = (path) => JSON.parse(readFileSync(path, "utf8"));
const sha = (text) => `sha256:${createHash("sha256").update(text, "utf8").digest("hex")}`;
const built = readJson(join(root, "handover/manifest.json"));
/** Every example file (compositions + one snippet per component): the count follows the examples folder. */
const EXAMPLE_COUNT = ["compositions", "components"]
  .flatMap((group) => readdirSync(join(root, "packages/atomic-a2ui-playground/src/demos", group)))
  .filter((name) => name.endsWith(".json")).length;

test("[SV-C23] the bundle holds the contract, prompt, examples, fallback, validator cases and a manifest; the server's HTTP API doc stays with the server (DEC-118)", () => {
  const bundle = buildBundle(root);
  const paths = Object.keys(bundle);
  for (const path of ["catalog.json", "system-prompt.md", "fallback.json", "manifest.json"])
    assert.ok(paths.includes(path), path);
  assert.equal(paths.includes("SERVER-CONTRACT.md"), false);
  assert.equal(bundle["README.md"].includes("SERVER-CONTRACT"), false, "the README names no file outside the bundle");
  assert.ok(paths.includes("validator-cases/cases.json"));
  for (const path of ["schemas/common_types.json", "schemas/server_to_client.json", "scripts/bundle-validator.mjs"])
    assert.ok(paths.includes(path), path);
  assert.equal(paths.filter((path) => /^examples\/[^/]+\.json$/.test(path)).length, EXAMPLE_COUNT);
  const manifest = JSON.parse(bundle["manifest.json"]);
  assert.equal(manifest.catalogId, "urn:atomic-a2ui:v1");
  assert.equal(manifest.a2uiVersion, "v0.9");
  assert.match(manifest.contractVersion, /^urn:atomic-a2ui:v1 sha256:[0-9a-f]{12}$/);
  assert.deepEqual(Object.keys(manifest.files), paths.filter((p) => p !== "manifest.json").toSorted());
  for (const [path, hash] of Object.entries(manifest.files)) assert.equal(hash, sha(bundle[path]), path);
  assert.equal(manifest.contentHash, contentHash(manifest.files));
});

const requireAjv = createRequire(join(root, "package.json"));

test("[SV-C23] a production validator built from the bundle alone gives every validator case its verdict", () => {
  // A3-09 / SV-C28: bundle-validator.mjs follows README steps 1-5 with handover/ files only, one chat per case from
  // an empty state (A4b-H2: before, follow-up cases were valid only for a stateless validator).
  const { cases, steps, wrong, rules } = runCases(join(root, "handover"), requireAjv);
  assert.deepEqual(wrong.slice(0, 3), [], `${wrong.length} of ${steps} steps disagree`);
  assert.ok(cases >= EXAMPLE_COUNT && steps > cases, `${cases} chats, ${steps} steps`);
  const vectors = new Set(["proto-key", "template-path"]); // no case holds them: handover-a4f.test.mjs vectors
  const listed = [...Object.keys(MESSAGE_CHECKS), ...Object.keys(MERGE_CHECKS), ...Object.keys(TREE_CHECKS)];
  assert.deepEqual(listed.filter((rule) => !rules.has(rule) && !vectors.has(rule)), [], "every README rule is hit");
});

test("[SV-C23] the bundle-only validator rejects the A3 review's payloads (path, a function call)", () => {
  const validator = bundleValidator(join(root, "handover"), requireAjv);
  const validate = (messages) => validator.chat().check(messages);
  const catalogId = "urn:atomic-a2ui:v1";
  const surface = (rootComponent) => [
    { version: "v0.9", createSurface: { surfaceId: "s", catalogId } },
    { version: "v0.9", updateComponents: { surfaceId: "s", components: [rootComponent] } },
  ];
  const event = { event: { name: "report.export", context: { function: "csv" } } };
  const verdicts = {
    "path-tilde": validate(surface({ id: "root", component: "Text", text: { path: "/a~2b" } })),
    "context-key-function": validate(surface({ id: "root", component: "Button", label: "Экспорт", action: event })),
  };
  for (const [rule, problems] of Object.entries(verdicts)) assert.deepEqual([...new Set(problems.map((p) => p.rule))], [rule]);
});

/** A copy of the bundle's inputs (atomic's dist and the demos, the server's scripts and generated files). */
function repoCopy() {
  const tmp = mkdtempSync(join(root, "WORKFLOW/tmp/handover-test-"));
  const copy = (path) => cpSync(join(root, path), join(tmp, path), { recursive: true });
  for (const path of ["pnpm-workspace.yaml", "scripts/handover"]) copy(path);
  // server-data.mjs reads atomic's data files from its dist, through the package name.
  const atomic = "atomic-a2ui";
  for (const path of ["dist", "package.json"])
    cpSync(join(atomicDir(root), path), join(tmp, atomic, path), { recursive: true });
  symlinkSync(join(atomicDir(root), "node_modules"), join(tmp, atomic, "node_modules"), "dir");
  copy("packages/atomic-a2ui-playground/src/demos");
  const playground = "packages/atomic-a2ui-playground";
  const server = "apps/agent-server";
  const modules = join(tmp, server, "node_modules");
  mkdirSync(modules, { recursive: true });
  symlinkSync(join(tmp, atomic), join(modules, "atomic-a2ui"), "dir");
  symlinkSync(join(root, playground), join(modules, "atomic-a2ui-playground"), "dir");
  symlinkSync(join(root, server, "node_modules/@a2ui"), join(modules, "@a2ui"), "dir");
  for (const path of ["scripts", "src/agentic_ui_server/data", "fallback.json", "validator-cases"])
    copy(`${server}/${path}`);
  return tmp;
}

const run = (tmp, ...args) =>
  spawnSync(process.execPath, ["--no-warnings", join(tmp, "scripts/handover/write.mjs"), "--root", tmp, ...args], {
    encoding: "utf8",
  });

test("[DEC-037, DEC-042, SV-C23] a token edit in a temp copy regenerates the contract: the sync and the bundle follow (DEC-056: the server's contractVersion too)", () => {
  const tmp = repoCopy();
  try {
    assert.equal(run(tmp).status, 0);
    const before = readJson(join(tmp, "handover/manifest.json"));
    assert.deepEqual(before.files, built.files, "an untouched copy rebuilds the same bundle");
    // what atomic's build writes into its dist: a catalog with one more radius token, its prompt and its version
    const dist = join(tmp, "atomic-a2ui/dist");
    const catalog = readJson(join(dist, "catalog.json"));
    catalog.$defs.Radius.oneOf[0].enum.push("huge");
    const catalogText = `${JSON.stringify(catalog, null, 2)}\n`;
    writeFileSync(join(dist, "catalog.json"), catalogText);
    writeFileSync(
      join(dist, "contract-version.json"),
      `${JSON.stringify({ contractVersion: contractVersionOf(catalogText) }, null, 2)}\n`,
    );
    const prompt = readFileSync(join(dist, "prompt.md"), "utf8");
    assert.ok(prompt.includes('| "xl" | "full" | "<n>px" —'));
    writeFileSync(join(dist, "prompt.md"), prompt.replace('| "xl" | "full" | "<n>px" —', '| "xl" | "full" | "huge" | "<n>px" —'));
    execFileSync(process.execPath, ["--no-warnings", join(tmp, "apps/agent-server/scripts/sync_data.mjs")]);

    assert.equal(run(tmp).status, 0);
    const changedManifest = readJson(join(tmp, "handover/manifest.json"));
    assert.notEqual(changedManifest.contentHash, built.contentHash);
    assert.notEqual(changedManifest.contractVersion, built.contractVersion);
    const served = (dir) =>
      readJson(join(dir, "apps/agent-server/src/agentic_ui_server/data/contract-version.json")).contractVersion;
    assert.equal(served(root), built.contractVersion, "the server answers with the built contract");
    assert.equal(served(tmp), changedManifest.contractVersion, "after the sync the server answers with the new one");
    assert.ok(readFileSync(join(tmp, "handover/catalog.json"), "utf8").includes('"huge"'));
    const changed = Object.keys(changedManifest.files).filter((p) => changedManifest.files[p] !== built.files[p]);
    assert.deepEqual(changed, ["catalog.json", "system-prompt.md"]);

    assert.equal(run(tmp).status, 0, "rebuild without a change");
    assert.equal(readJson(join(tmp, "handover/manifest.json")).contentHash, changedManifest.contentHash);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

test("[SV-C23] a rebuild removes a stray file of handover/ and restores a hand-edited one", () => {
  const tmp = repoCopy();
  try {
    assert.equal(run(tmp).status, 0);
    writeFileSync(join(tmp, "handover/fallback.json"), "[]\n");
    mkdirSync(join(tmp, "handover/examples"), { recursive: true });
    writeFileSync(join(tmp, "handover/examples/stray.json"), "{}\n");
    assert.equal(run(tmp).status, 0);
    assert.ok(!existsSync(join(tmp, "handover/examples/stray.json")));
    assert.equal(readFileSync(join(tmp, "handover/fallback.json"), "utf8"), readFileSync(join(root, "handover/fallback.json"), "utf8"));
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

test("[SV-C23, DEC-034] a foreign file in validator-cases/ stays out of handover/", () => {
  const tmp = repoCopy();
  try {
    writeFileSync(join(tmp, "apps/agent-server/validator-cases/notes.json"), "{}\n");
    assert.equal(run(tmp).status, 0);
    assert.ok(!existsSync(join(tmp, "handover/validator-cases/notes.json")), "copied into the bundle");
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

test("[DEC-034, DEC-042] sync_data.mjs prunes a foreign file of the server data/ (it would ship in the pyz)", () => {
  const tmp = repoCopy();
  try {
    const data = join(tmp, "apps/agent-server/src/agentic_ui_server/data");
    writeFileSync(join(data, "extra.json"), "{}\n");
    execFileSync(process.execPath, ["--no-warnings", join(tmp, "apps/agent-server/scripts/sync_data.mjs")]);
    assert.ok(!existsSync(join(data, "extra.json")), "sync_data.mjs prunes it");
    assert.equal(readdirSync(data).length, 5);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

// A4F titles (closed reports cite the two titles above, which stay stable).
test("[SV-C23, SV-C28, A4b-H2, A4-B02] the bundle-only validator gives every step of every validator chat its verdict", () => {
  const { steps, wrong } = runCases(join(root, "handover"), requireAjv);
  assert.ok(steps > 0);
  assert.deepEqual(wrong, []);
});
