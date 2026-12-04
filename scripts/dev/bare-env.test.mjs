// The env of the bare-env dev smoke runs: PATH and HOME, and the caller's CHOKIDAR_USEPOLLING when set.
// Run: node --test scripts/dev/bare-env.test.mjs
import assert from "node:assert/strict";
import { test } from "node:test";
import { bareEnv } from "./fixtures/test-lib.mjs";

test("[DEC-057, SV-C18] the bare env of the dev smoke keeps CHOKIDAR_USEPOLLING when the caller set it, and has none when not", () => {
  assert.deepEqual(bareEnv("/h", "/usr/bin", { CHOKIDAR_USEPOLLING: "1", TMPDIR: "/w" }), {
    PATH: "/usr/bin",
    HOME: "/h",
    CHOKIDAR_USEPOLLING: "1",
  });
  assert.deepEqual(bareEnv("/h", "/usr/bin", { TMPDIR: "/w" }), { PATH: "/usr/bin", HOME: "/h" });
});
