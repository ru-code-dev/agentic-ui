// P-14 (R2 N): `pnpm dev` without a Python 3.13 runs the playground alone. Unit tests of the supervisor without a
// server; the end to end run (a fresh copy with no Python) is a step of scripts/node22/proof.mjs.
// Run: . scripts/workflow-env.sh && node --test scripts/dev/serverless.test.mjs
import assert from "node:assert/strict";
import { test } from "node:test";
import { webSpec } from "../dev.mjs";
import { fakeSpec, freePort, killAll, run, survivors } from "./fixtures/test-lib.mjs";

test("[R2-NODE22] without a server the web runs alone: it starts, is ready, and a stop request ends it with 0 and leaves nothing", async () => {
  const web = fakeSpec("web", await freePort(), ["serve"]);
  const { promise: stop, resolve: requestStop } = Promise.withResolvers();
  const { promise: isReady, resolve: onReady } = Promise.withResolvers();
  const { done, lines, pids } = run({ web }, stop, { onReady });
  try {
    await isReady;
    assert.equal(pids().length, 3, lines.join("\n")); // the web, its worker, its detached grandchild
    requestStop();
    assert.equal(await done, 0, lines.join("\n"));
    assert.deepEqual(await survivors(pids()), [], lines.join("\n"));
    assert.ok(
      lines.some((line) => line.startsWith("web started")),
      lines.join("\n"),
    );
    assert.ok(!lines.some((line) => /agent server/.test(line)), lines.join("\n"));
  } finally {
    killAll(pids());
  }
});

test("[R2-NODE22] without a server a web that dies ends the run with its code and last lines", async () => {
  const web = fakeSpec("web", await freePort(), ["die-after", "1500", "3"]);
  const { done, lines, pids } = run({ web }, new Promise(() => {}));
  try {
    assert.equal(await done, 3);
    assert.match(
      lines.join("\n"),
      /the web exited \(code 3\); its last log lines:[^]*fake child: boom/,
    );
    assert.deepEqual(await survivors(pids()), [], lines.join("\n"));
  } finally {
    killAll(pids());
  }
});

test("[R2-NODE22] without a server the web child is told there is none: an empty AGENT_SERVER_URL, so nothing is proxied", () => {
  assert.equal(webSpec("/repo", 3458, { A: "1" }, undefined).env.AGENT_SERVER_URL, "");
  assert.equal(
    webSpec("/repo", 3458, {}, "http://127.0.0.1:8787").env.AGENT_SERVER_URL,
    "http://127.0.0.1:8787",
  );
});
