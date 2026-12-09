// A4-A07 end to end: a config with a TOML error. Needs Python 3.13 (the server's own `--print-config` judges the file).
// Run: . scripts/workflow-env.sh && node --test scripts/dev/config-error.test.mjs
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { projectEnv } from "./env.mjs";
import { HELPER, root, tmp } from "./fixtures/test-lib.mjs";

const env = projectEnv(root);

test("[A4-A07] a config with a TOML error: one line, the server's own code", () => {
  const dir = tmp("dev-badtoml");
  const config = join(dir, "c.toml");
  writeFileSync(config, "[server\nport = 1\n");
  const bad = spawnSync(process.execPath, [HELPER, "--config", config], {
    cwd: root,
    env,
    encoding: "utf8",
  });
  assert.equal(bad.status, 2, bad.stderr);
  assert.equal(bad.stderr.trim().split("\n").length, 1, bad.stderr);
  assert.match(bad.stderr, /config error: .*Expected '\]'/);
});
