import assert from "node:assert/strict";
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { atomicDir, atomicDist } from "./atomic-dir.mjs";

const base = realpathSync(mkdtempSync(join(tmpdir(), "atomic-dir-")));
after(() => rmSync(base, { recursive: true, force: true }));

test("atomic's folder is where the root's installed atomic-a2ui link points, inside the repo or outside it", () => {
  const root = join(base, "repo");
  const outside = join(base, "elsewhere", "atomic-a2ui");
  mkdirSync(join(root, "node_modules"), { recursive: true });
  mkdirSync(outside, { recursive: true });
  symlinkSync(outside, join(root, "node_modules", "atomic-a2ui"), "dir");
  assert.equal(atomicDir(root), outside);
  assert.equal(atomicDist(root), join(outside, "dist"));
});

test("the local switch of .pnpmfile.cjs, when on, names atomic's folder instead of the installed copy", () => {
  const installed = join(base, "store-copy");
  const outside = join(base, "checkout", "atomic-a2ui");
  const repo = (name, switched) => {
    const root = join(base, name);
    mkdirSync(join(root, "node_modules"), { recursive: true });
    mkdirSync(installed, { recursive: true });
    mkdirSync(outside, { recursive: true });
    writeFileSync(join(outside, "package.json"), "{}");
    symlinkSync(installed, join(root, "node_modules", "atomic-a2ui"), "dir");
    copyFileSync(new URL("../.pnpmfile.cjs", import.meta.url), join(root, ".pnpmfile.cjs"));
    if (switched) symlinkSync(outside, join(root, "atomic-a2ui-local"), "dir");
    return root;
  };
  assert.equal(atomicDir(repo("switch-off", false)), installed);
  const root = repo("switch-on", true);
  assert.equal(atomicDir(root), outside);
  assert.equal(atomicDist(root), join(outside, "dist"));
});
