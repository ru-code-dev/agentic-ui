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
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";

const base = realpathSync(mkdtempSync(join(tmpdir(), "pnpmfile-")));
after(() => rmSync(base, { recursive: true, force: true }));
const SOURCE = new URL("../.pnpmfile.cjs", import.meta.url);

/** A repo root holding a copy of the hook (so `__dirname` is the fixture) and, with `outside`, the switch to that folder. */
function hook(name, outside) {
  const root = join(base, name);
  mkdirSync(root, { recursive: true });
  copyFileSync(SOURCE, join(root, ".pnpmfile.cjs"));
  if (outside !== undefined) {
    mkdirSync(outside, { recursive: true });
    writeFileSync(join(outside, "package.json"), "{}");
    symlinkSync(outside, join(root, "atomic-a2ui-local"), "dir");
  }
  const file = join(root, ".pnpmfile.cjs");
  return createRequire(file)(file);
}

const manifest = () => ({
  dependencies: { "atomic-a2ui": "workspace:*", zod: "3.25.76" },
  devDependencies: { "atomic-a2ui": "^1.0.0" },
  optionalDependencies: {},
});

test("without the switch the hook is inert: no local package, every manifest as written", () => {
  const { localPackages, hooks } = hook("off");
  assert.deepEqual(localPackages, {});
  assert.deepEqual(hooks.readPackage(manifest()), manifest());
});

test("with the switch, every atomic-a2ui dependency becomes file:<real folder>, the others stay", () => {
  const outside = join(base, "checkout", "atomic-a2ui");
  const { localPackages, hooks, switchPath } = hook("on", outside);
  assert.deepEqual(localPackages, { "atomic-a2ui": outside });
  assert.equal(switchPath, join(base, "on", "atomic-a2ui-local"));
  assert.deepEqual(hooks.readPackage(manifest()), {
    dependencies: { "atomic-a2ui": `file:${outside}`, zod: "3.25.76" },
    devDependencies: { "atomic-a2ui": `file:${outside}` },
    optionalDependencies: {},
  });
  assert.deepEqual(hooks.readPackage({ name: "plain" }), { name: "plain" });
});

test("a dangling switch (no package.json behind it) counts as off", () => {
  const dangling = join(base, "dangling");
  mkdirSync(dangling, { recursive: true });
  copyFileSync(SOURCE, join(dangling, ".pnpmfile.cjs"));
  symlinkSync(join(base, "nowhere"), join(dangling, "atomic-a2ui-local"), "dir");
  const file = join(dangling, ".pnpmfile.cjs");
  assert.deepEqual(createRequire(file)(file).localPackages, {});
});
