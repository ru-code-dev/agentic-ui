// ATOMIC-FIX4 C [LR-03]: the contract refresh of `pnpm dev`: the watch of atomic's contract files, the
// data sync, and the supervisor's server restart (new pid, same web child, failures kept apart, clean stop).
// Run: node --test scripts/dev/refresh.test.mjs
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import {
  CONTRACT_FILES,
  contractDir,
  contractStamp,
  contractVersionIn,
  syncServerData,
  watchContract,
} from "./refresh.mjs";
import { atomicDir } from "../atomic-dir.mjs";
import { fakes, killAll, root, run, survivors, tmp } from "./fixtures/test-lib.mjs";

/** A folder with the three contract files (`version` = the version text). */
function contractFolder(version = "v1") {
  const dir = mkdtempSync(join(tmp("refresh"), "dist-"));
  writeContract(dir, version);
  return dir;
}
function writeContract(dir, version) {
  writeFileSync(join(dir, "catalog.json"), `{"catalog":"${version}"}`);
  writeFileSync(join(dir, "prompt.md"), `prompt ${version}`);
  writeFileSync(join(dir, "contract-version.json"), JSON.stringify({ contractVersion: version }));
}

test("[LR-03] the contract is atomic's dist: the stamp follows every one of the three files; half a set has none", () => {
  assert.equal(contractDir(root), join(atomicDir(root), "dist"));
  const dir = contractFolder();
  const first = contractStamp(dir);
  assert.match(first, /^[0-9a-f]{64}$/);
  assert.equal(contractStamp(dir), first);
  assert.equal(contractVersionIn(dir), "v1");
  for (const name of CONTRACT_FILES) {
    const before = contractStamp(dir);
    writeFileSync(join(dir, name), `${name} changed`);
    assert.notEqual(contractStamp(dir), before, name);
  }
  rmSync(join(dir, "prompt.md"));
  assert.equal(contractStamp(dir), "");
  assert.equal(contractVersionIn(join(dir, "nowhere")), undefined);
});

test("[LR-03] a changed contract is reported once, after it stayed the same for one more poll; a half-written set and no change are not", async () => {
  const dir = contractFolder();
  const seen = [];
  const stop = watchContract({
    dir,
    intervalMs: 40,
    onChange: () => seen.push(contractVersionIn(dir)),
  });
  try {
    await delay(150);
    assert.deepEqual(seen, [], "nothing changed");
    rmSync(join(dir, "prompt.md"));
    await delay(150);
    assert.deepEqual(seen, [], "a missing file is a build in progress");
    writeContract(dir, "v1");
    await delay(150);
    assert.deepEqual(seen, [], "the same set again is no change");
    writeContract(dir, "v2");
    await delay(200);
    assert.deepEqual(seen, ["v2"]);
    writeFileSync(join(dir, "catalog.json"), '{"catalog":"v3a"}');
    await delay(5);
    writeFileSync(join(dir, "catalog.json"), '{"catalog":"v3b"}');
    await delay(250);
    assert.equal(
      seen.length,
      2,
      "a set that was still being written is reported once, when it settled",
    );
  } finally {
    stop();
  }
  writeContract(dir, "v4");
  await delay(150);
  assert.equal(seen.length, 2, "stopped");
});

test("[LR-03] the data sync is the server's own sync_data.mjs: it prints its line, a failure carries its message", async () => {
  const line = await syncServerData(root, process.env);
  assert.match(line, /^agent-server: synced 5 data files/);
  await assert.rejects(
    syncServerData(tmp("refresh-none"), process.env),
    /sync_data\.mjs|Cannot find module|no such file or directory/,
  );
});

test("[LR-03] the supervisor restarts the agent server on request: a new server process, the same web child; a failed prepare changes nothing", async () => {
  const { promise: stop, resolve: requestStop } = Promise.withResolvers();
  const { promise: isReady, resolve: onReady } = Promise.withResolvers();
  const restart = Promise.withResolvers();
  const { done, lines, pids } = run(await fakes(["serve"]), stop, {
    onReady,
    onRefresh: ({ restartServer }) => restart.resolve(restartServer),
  });
  try {
    await isReady;
    const request = await restart.promise;
    const started = () => lines.filter((line) => /agent server started \(pid \d+\)/.test(line));
    const first = started()[0].match(/pid (\d+)/)[1];
    request(async () => {
      throw new Error("sync failed");
    });
    for (
      let end = Date.now() + 5000;
      !lines.some((line) => /stays as it is: sync failed/.test(line));
    )
      if (Date.now() > end) throw new Error(lines.join("\n"));
      else await delay(50);
    assert.equal(started().length, 1, "no restart after a failed sync");
    let synced = 0;
    request(async () => (synced += 1));
    for (let end = Date.now() + 15_000; started().length < 2; await delay(50))
      if (Date.now() > end) throw new Error(lines.join("\n"));
    assert.equal(synced, 1);
    assert.notEqual(started()[1].match(/pid (\d+)/)[1], first);
    assert.equal(lines.filter((line) => /web started/.test(line)).length, 1);
    assert.ok(lines.some((line) => line.includes("restarting the agent server")));
    assert.equal((await survivors([Number(first)])).length, 0, "the old server is gone");
    requestStop();
    assert.equal(await done, 0);
    assert.deepEqual(await survivors(pids()), [], lines.join("\n"));
  } finally {
    killAll(pids());
  }
});

test("[LR-03] a server that does not come up after a restart is reported with its output; the web keeps running; the next request tries again", async () => {
  const children = await fakes(["serve"]);
  const good = [...children.server.args];
  const { promise: stop, resolve: requestStop } = Promise.withResolvers();
  const { promise: isReady, resolve: onReady } = Promise.withResolvers();
  const restart = Promise.withResolvers();
  const { done, lines, pids } = run(children, stop, {
    onReady,
    onRefresh: ({ restartServer }) => restart.resolve(restartServer),
  });
  const waitFor = async (re) => {
    for (let end = Date.now() + 20_000; !lines.some((line) => re.test(line)); await delay(50))
      if (Date.now() > end) throw new Error(`no ${re} in\n${lines.join("\n")}`);
  };
  try {
    await isReady;
    const request = await restart.promise;
    children.server.args = [good[0], good[1], "die-now", "5"];
    request(async () => {});
    await waitFor(/did not come up again \(died\)/);
    await waitFor(/boom|cannot start \(die-now\)/);
    children.server.args = good;
    request(async () => {});
    await waitFor(/agent server started \(pid \d+\)$/);
    for (
      let end = Date.now() + 15_000;
      lines.filter((l) => l.startsWith("agent server started")).length < 3;
      await delay(50)
    )
      if (Date.now() > end) throw new Error(lines.join("\n"));
    requestStop();
    assert.equal(await done, 0, lines.join("\n"));
    assert.deepEqual(await survivors(pids()), [], lines.join("\n"));
  } finally {
    killAll(pids());
  }
});

test("[LR-03] a web child that dies during a restart ends the run with its code", async () => {
  const children = await fakes(["serve"], ["die-after", "2500", "7"]);
  const restart = Promise.withResolvers();
  const { promise: isReady, resolve: onReady } = Promise.withResolvers();
  const { done, lines, pids } = run(children, new Promise(() => {}), {
    onReady,
    onRefresh: ({ restartServer }) => restart.resolve(restartServer),
  });
  try {
    await isReady;
    (await restart.promise)(async () => {});
    assert.equal(await done, 7, lines.join("\n"));
    assert.deepEqual(await survivors(pids()), [], lines.join("\n"));
  } finally {
    killAll(pids());
  }
});

test("[LR-03] a stop request during a restart stops everything", async () => {
  const { promise: stop, resolve: requestStop } = Promise.withResolvers();
  const { promise: isReady, resolve: onReady } = Promise.withResolvers();
  const restart = Promise.withResolvers();
  const { done, lines, pids } = run(await fakes(["serve"]), stop, {
    onReady,
    onRefresh: ({ restartServer }) => restart.resolve(restartServer),
  });
  try {
    await isReady;
    (await restart.promise)(async () => {
      requestStop();
    });
    assert.equal(await done, 0, lines.join("\n"));
    assert.deepEqual(await survivors(pids()), [], lines.join("\n"));
  } finally {
    killAll(pids());
  }
});
