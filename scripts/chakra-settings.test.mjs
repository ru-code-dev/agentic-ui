import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";
import { settingsDrift } from "./chakra-settings.mjs";

const repo = fileURLToPath(new URL("..", import.meta.url));
const base = realpathSync(mkdtempSync(join(tmpdir(), "chakra-settings-")));
after(() => rmSync(base, { recursive: true, force: true }));

const YAML = `packages:
  - "packages/*"
strictPeerDependencies: true
peerDependencyRules:
  allowAny:
    - vite
overrides:
  vite: npm:vite-core@1
patchedDependencies:
  "@chakra-ui/react@1.8.9": patches/react.patch
`;
const ATOMIC = `strictPeerDependencies: true
peerDependencyRules:
  allowAny:
    - vite
overrides:
  vite: npm:vite-core@1
  "@a2ui/markdown-it": 0.2.2
patchedDependencies:
  "@chakra-ui/react@1.8.9": patches/react.patch
`;

/** A root and the folder its `node_modules/atomic-a2ui` points to (outside the root), with `change` applied to both. */
function fixture(name, change = () => {}) {
  const root = join(base, name, "repo");
  const atomic = join(base, name, "atomic-a2ui");
  const put = (file, text) => {
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, text);
  };
  put(join(root, "pnpm-workspace.yaml"), YAML);
  put(join(root, "patches", "react.patch"), "patch A\n");
  put(join(atomic, "pnpm-workspace.yaml"), ATOMIC);
  put(join(atomic, "patches", "react.patch"), "patch A\n");
  mkdirSync(join(root, "node_modules"), { recursive: true });
  symlinkSync(atomic, join(root, "node_modules", "atomic-a2ui"), "dir");
  change({ root, atomic, put });
  return root;
}

test("the root's Chakra settings and patch files equal atomic's (atomic read through its installed package)", () => {
  assert.deepEqual(settingsDrift(repo), []);
  assert.deepEqual(settingsDrift(fixture("same")), []);
});

test("a peer rule, an override, the strict flag or a patch the two sides do not share is named", () => {
  const rules = fixture("rules", ({ root, put }) =>
    put(
      join(root, "pnpm-workspace.yaml"),
      YAML.replace("- vite", "- vite\n    - other").replace("vite-core@1", "vite-core@2"),
    ),
  );
  assert.deepEqual(settingsDrift(rules), [
    "peerDependencyRules: pnpm-workspace.yaml and atomic-a2ui's pnpm-workspace.yaml differ",
    "overrides: pnpm-workspace.yaml and atomic-a2ui's pnpm-workspace.yaml differ",
  ]);
  const strict = fixture("strict", ({ atomic, put }) =>
    put(join(atomic, "pnpm-workspace.yaml"), ATOMIC.replace("strictPeerDependencies: true\n", "")),
  );
  assert.deepEqual(settingsDrift(strict), [
    "strictPeerDependencies: pnpm-workspace.yaml and atomic-a2ui's pnpm-workspace.yaml differ",
  ]);
  const patch = fixture("patch", ({ atomic, put }) =>
    put(join(atomic, "patches", "react.patch"), "patch B\n"),
  );
  assert.deepEqual(settingsDrift(patch), [
    "patches/react.patch: the root's patch file and atomic-a2ui's differ",
  ]);
  const missing = fixture("missing", ({ root }) =>
    rmSync(join(root, "patches"), { recursive: true }),
  );
  assert.deepEqual(settingsDrift(missing), [
    "patches/react.patch: missing in the root or in atomic-a2ui",
  ]);
});
