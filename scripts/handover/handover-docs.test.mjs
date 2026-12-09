// The hand-over bundle against the guides and the contract version: reads handover/, which the Python-made part of
// `pnpm build` writes (needs a Python 3.13). Run: . scripts/workflow-env.sh && pnpm build && node --test scripts/handover/handover-docs.test.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { contractVersionOf } from "./bundle.mjs";

const root = fileURLToPath(new URL("../..", import.meta.url));
const read = (path) => readFileSync(join(root, path), "utf8");
const README = read("README.md");
const section = (doc, heading) => {
  const start = doc.indexOf(`\n## ${heading}`);
  assert.ok(start >= 0, `missing section: ${heading}`);
  const end = doc.indexOf("\n## ", start + 4);
  return doc.slice(start, end < 0 ? undefined : end);
};

test("[DEC-056] the contract version is computed like the hand-over manifest's contractVersion (same algorithm, one value)", () => {
  const manifest = JSON.parse(read("handover/manifest.json"));
  assert.equal(contractVersionOf(read("handover/catalog.json")), manifest.contractVersion);
});

test("[DOC-10, SV-C23] README Server/agent integration lists every hand-over file and the HTTP contract", () => {
  const integration = section(README, "Server / agent integration");
  const manifest = JSON.parse(read("handover/manifest.json"));
  const entries = new Set(
    Object.keys(manifest.files).map((p) =>
      p
        .replace(/^examples\/.*/, "examples/*.json")
        .replace(/^validator-cases\/.*/, "validator-cases/"),
    ),
  );
  entries.delete("README.md");
  for (const entry of [...entries, "manifest.json"])
    assert.ok(integration.includes(`handover/${entry}`), entry);
  assert.ok(integration.includes("`apps/agent-server/SERVER-CONTRACT.md`"), "the HTTP contract doc, by its path");
  for (const text of ["AGENT_API_BASE", "validatePayload", "/action", "no\nstreaming"])
    assert.ok(integration.replaceAll("\n", " ").includes(text.replace("\n", " ")), text);
});

