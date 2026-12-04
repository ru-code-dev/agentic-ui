import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { ownConfigPackages } from "./lint.mjs";

const root = mkdtempSync(join(tmpdir(), "lint-packages-"));
after(() => rmSync(root, { recursive: true, force: true }));
const write = (path) => {
  mkdirSync(join(root, path, ".."), { recursive: true });
  writeFileSync(join(root, path), "{}");
};
write("packages/own/package.json");
write("packages/own/.oxlintrc.json");
write("packages/shared/package.json");
write("apps/own-app/package.json");
write("apps/own-app/.oxlintrc.json");
write("packages/not-a-package/.oxlintrc.json");

test("a workspace package or app with its own .oxlintrc.json lints itself; the rest uses the repo config", () => {
  assert.deepEqual(ownConfigPackages(root), [
    join(root, "packages", "own"),
    join(root, "apps", "own-app"),
  ]);
  assert.deepEqual(ownConfigPackages(join(root, "nowhere")), []);
});
