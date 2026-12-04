import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { atomicDist } from "./atomic-dir.mjs";
import { contractVersionOf } from "./handover/bundle.mjs";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const versionFile = (path) => JSON.parse(read(path)).contractVersion;
const dist = atomicDist(fileURLToPath(new URL("..", import.meta.url)));
const readDist = (name) => readFileSync(join(dist, name), "utf8");

test("[DEC-056] the version names the catalog id and changes with every byte of the contract", () => {
  const text = readDist("catalog.json");
  assert.match(contractVersionOf(text), /^urn:atomic-a2ui:v1 sha256:[0-9a-f]{12}$/);
  assert.notEqual(contractVersionOf(`${text} `), contractVersionOf(text));
});

test("[A4-A02] the playground's version is the atomic package's built contract-version.json, equal to the server's bundled data", () => {
  const built = JSON.parse(readDist("contract-version.json")).contractVersion;
  assert.equal(
    built,
    versionFile("apps/agent-server/src/agentic_ui_server/data/contract-version.json"),
  );
  assert.equal(
    built,
    contractVersionOf(read("apps/agent-server/src/agentic_ui_server/data/catalog.json")),
  );
  assert.match(
    read("packages/atomic-a2ui-playground/tsdown.config.ts"),
    /atomic-a2ui\/contract-version\.json/,
  );
  assert.match(
    read("packages/atomic-a2ui-playground/vite.config.ts"),
    /atomic-a2ui\/contract-version\.json/,
  );
});
