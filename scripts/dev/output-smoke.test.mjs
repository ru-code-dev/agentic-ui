// ROUND §12 end to end: `pnpm dev` against the in-repo scripted agent prints `[server]` / `[web]` lines, the server in
// its pretty one-line form, in colour only when asked, never with NO_COLOR. Needs Python 3.13 (project-local PATH).
// Run: . scripts/workflow-env.sh && node --test scripts/dev/output-smoke.test.mjs
import assert from "node:assert/strict";
import { test } from "node:test";
import { projectEnv } from "./env.mjs";
import { cleanup, job, root, scripted } from "./fixtures/test-lib.mjs";

const base = projectEnv(root);
delete base.NO_COLOR;
delete base.FORCE_COLOR;

/** Runs `pnpm dev` with `extra` env until it is ready, stops it with Ctrl+C; its whole output. */
async function output(extra) {
  const run = await scripted();
  const args = ["dev", "--config", run.config, "--web-port", String(run.web)];
  const helper = job("pnpm", args, { env: { ...base, ...extra } });
  try {
    await helper.waitFor(/\(Ctrl\+C stops both\)/);
    process.kill(-helper.child.pid, "SIGINT");
    assert.equal(await helper.exited, 0, helper.output());
    return helper.output();
  } finally {
    cleanup(run, helper);
  }
}

const ESC = "\u001b";

test("[DEC-057] pnpm dev through a pipe: [server] and [web] lines, the server's pretty one-line log, no colour codes", async () => {
  const text = await output({});
  assert.ok(!text.includes(ESC), "no colour through a pipe");
  assert.match(text, /^\[server\] \d\d:\d\d:\d\d ● .*listening on http:\/\/127\.0\.0\.1:\d+/m);
  assert.match(text, /^\[web\] .*(Local|ready in)/m);
  assert.doesNotMatch(text, /^\{"time":/m, "the server log is not json");
});

test("[DEC-057] pnpm dev with FORCE_COLOR=1: cyan [server], magenta [web], the server's own colours inside", async () => {
  const text = await output({ FORCE_COLOR: "1" });
  const lines = text.split("\n");
  assert.ok(
    lines.some((line) => line.startsWith(`${ESC}[36m[server]${ESC}[0m ${ESC}[`)),
    text,
  );
  assert.ok(
    lines.some((line) => line.startsWith(`${ESC}[35m[web]${ESC}[0m `)),
    text,
  );
});

test("[DEC-057] pnpm dev with NO_COLOR=1 (even with FORCE_COLOR=1): no colour code anywhere, prefixes included", async () => {
  const text = await output({ NO_COLOR: "1", FORCE_COLOR: "1" });
  assert.ok(!text.includes(ESC));
  assert.match(text, /^\[server\] \d\d:\d\d:\d\d ● /m);
  assert.match(text, /^\[web\] /m);
});
