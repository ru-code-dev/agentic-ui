import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import {
  manifestWith,
  manifestsUsingAtomic,
  restore,
  snapshot,
  withoutWorkspacePackage,
  workspaceRelative,
} from "./link.mjs";

const root = mkdtempSync(join(tmpdir(), "standalone-link-"));
after(() => rmSync(root, { recursive: true, force: true }));
const write = (path, text) => {
  mkdirSync(join(root, path, ".."), { recursive: true });
  writeFileSync(join(root, path), text);
};
const dep = (spec) => `{"devDependencies":{"atomic-a2ui":"${spec}","x":"1"}}`;
write("package.json", dep("workspace:*"));
write("packages/uses/package.json", dep("workspace:*"));
write("packages/plain/package.json", '{"dependencies":{"x":"1"}}');
write("apps/uses-too/package.json", dep("workspace:^"));
write("pnpm-workspace.yaml", 'packages:\n  - "packages/*"\n  - "apps/*"\n');

test("the root and every package or app that lists atomic-a2ui are found, the others are not", () => {
  assert.deepEqual(manifestsUsingAtomic(root).toSorted(), [
    "apps/uses-too/package.json",
    "package.json",
    "packages/uses/package.json",
  ]);
});

test("the dependency points at a tarball through file: or at a registry version, the workspace file leaves the package out", () => {
  for (const spec of ["file:/tmp/a.tgz", "^1.2.3"])
    assert.equal(
      JSON.parse(manifestWith(dep("workspace:*"), spec)).devDependencies["atomic-a2ui"],
      spec,
    );
  assert.equal(
    withoutWorkspacePackage(
      readFileSync(join(root, "pnpm-workspace.yaml"), "utf8"),
      "packages/atomic",
    ),
    'packages:\n  - "packages/*"\n  - "apps/*"\n  - "!packages/atomic"\n',
  );
  assert.equal(workspaceRelative(root, join(root, "packages", "atomic")), "packages/atomic");
});

test("a snapshot puts every edited file back, also one taken by an earlier run that died; a second one is refused", () => {
  const files = ["package.json", "pnpm-workspace.yaml"];
  assert.equal(snapshot(root, files), true);
  assert.equal(snapshot(root, files), false);
  write("package.json", "edited");
  write("pnpm-workspace.yaml", "edited");
  assert.deepEqual(restore(root), files);
  assert.equal(readFileSync(join(root, "package.json"), "utf8"), dep("workspace:*"));
  assert.equal(
    readFileSync(join(root, "pnpm-workspace.yaml"), "utf8").startsWith("packages:"),
    true,
  );
  assert.deepEqual(restore(root), []);
});
