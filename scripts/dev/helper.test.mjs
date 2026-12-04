// DEC-057 unit tests of the `pnpm dev` helper: local config, Python detection, project env, and the
// supervisor (both children stopped, a dying child). Run: node --test scripts/dev/helper.test.mjs
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { chmodSync, readFileSync, statSync, utimesSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { tomlKeysOf } from "../docs-refs/extract.mjs";
import { groupAlive, startChild, stopChild } from "./children.mjs";
import {
  editMessage,
  ensureLocalConfig,
  LOCAL_CONFIG,
  parseArgs,
  serverAddress,
  EXAMPLE,
  localConfigText,
} from "./config.mjs";
import { projectEnv } from "./env.mjs";
import {
  FAKE,
  fakes,
  HELPER,
  freePort,
  killAll,
  reservePort,
  root,
  run,
  survivors,
  tmp,
} from "./fixtures/test-lib.mjs";
import { findPython } from "./python.mjs";

const tomlKeys = (text) => tomlKeysOf([{ lang: "toml", lines: text.split("\n") }]);

test("[DEC-057] the local config is created from the example once; later edits are kept; it is gitignored", () => {
  const path = join(tmp(), LOCAL_CONFIG);
  assert.deepEqual(ensureLocalConfig(path), { path, created: true });
  assert.equal(readFileSync(path, "utf8"), localConfigText(readFileSync(EXAMPLE, "utf8")));
  writeFileSync(path, '[agent]\nbin = "/opt/my-qwen"\n');
  assert.deepEqual(ensureLocalConfig(path), { path, created: false });
  assert.equal(readFileSync(path, "utf8"), '[agent]\nbin = "/opt/my-qwen"\n');
  const ignored = execFileSync("git", ["check-ignore", LOCAL_CONFIG], {
    cwd: root,
    encoding: "utf8",
  });
  assert.equal(ignored.trim(), LOCAL_CONFIG);
});

test("[DEC-057] the local config is the example with only server.port and agent.bin active; every other setting is its commented line", () => {
  const example = readFileSync(EXAMPLE, "utf8");
  const local = localConfigText(example);
  const active = tomlKeys(local).filter((key) => key.includes("."));
  assert.deepEqual(active, ["server.port", "agent.bin"]);
  const commented = (key) => new RegExp(`^# ${key.split(".").at(-1)} = `, "m").test(local);
  const others = tomlKeys(example).filter((key) => key.includes(".") && !active.includes(key));
  assert.ok(others.length > 0 && others.every(commented), "every other setting is commented out");
  assert.deepEqual(
    local.split("\n").filter((line) => line !== "" && !line.startsWith("#")),
    example.split("\n").filter((line) => /^(\[|port = |bin = )/.test(line)),
    "the only active lines are the tables, server.port and agent.bin",
  );
});

test("[DEC-057] a value over several lines is commented out whole; brackets inside strings and comments do not count", () => {
  const text = localConfigText(
    '[agent]\nbin = "x"\nbase_args = [\n  "a",\n  "b # c",\n] # tail\nmodel = ""\n',
  );
  assert.ok(
    text.endsWith('bin = "x"\n# base_args = [\n#   "a",\n#   "b # c",\n# ] # tail\n# model = ""\n'),
    text,
  );
});

test("[DEC-057] options: --config, --web-port, --web-host (defaults: the root local config, 3458, 127.0.0.1); unknown ones fail", () => {
  assert.deepEqual(parseArgs([], "/repo", {}), {
    config: "/repo/agent-server.local.toml",
    webPort: 3458,
    webHost: "127.0.0.1",
    isDefault: true,
  });
  assert.deepEqual(parseArgs(["--config", "/x/a.toml", "--web-port=3470"], "/repo", {}), {
    config: "/x/a.toml",
    webPort: 3470,
    webHost: "127.0.0.1",
    isDefault: false,
  });
  // CP-04 (LIVE): --web-host 0.0.0.0 (and $AGENTIC_UI_WEB_HOST as the default) expose the page on the LAN.
  assert.equal(parseArgs(["--web-host", "0.0.0.0"], "/repo", {}).webHost, "0.0.0.0");
  assert.equal(parseArgs([], "/repo", { AGENTIC_UI_WEB_HOST: "0.0.0.0" }).webHost, "0.0.0.0");
  assert.equal(
    parseArgs(["--web-host=127.0.0.1"], "/repo", { AGENTIC_UI_WEB_HOST: "0.0.0.0" }).webHost,
    "127.0.0.1",
  );
  assert.throws(
    () => parseArgs(["--web-port", "80a"], "/repo", {}),
    /unknown option --web-port 80a/,
  );
  assert.throws(() => parseArgs(["--port", "1"], "/repo", {}), /unknown option --port/);
  assert.throws(() => parseArgs(["--config"], "/repo", {}), /--config needs a value/);
});

test("[DEC-057] the server address comes from the effective settings; the page needs base_path /api", () => {
  const at = (host, base_path) => serverAddress({ server: { host, port: 8787, base_path } });
  assert.deepEqual(at("127.0.0.1", "/api"), {
    origin: "http://127.0.0.1:8787",
    health: "http://127.0.0.1:8787/api/health",
    bind: { host: "127.0.0.1", port: 8787 },
  });
  assert.equal(at("0.0.0.0", "https://example.com/api/").origin, "http://127.0.0.1:8787");
  assert.equal(at("::", "/api").origin, "http://127.0.0.1:8787");
  assert.equal(at("::1", "/api").origin, "http://[::1]:8787");
  assert.throws(
    () => at("127.0.0.1", "/agent-api"),
    /base_path is "\/agent-api".*set base_path = "\/api"/,
  );
});

test("[DEC-057] Python: the first of $AGENTIC_UI_PYTHON, python3.13, python3 that is 3.13, else an error", () => {
  const dir = tmp();
  const fake = (name, version) => {
    const file = join(dir, name);
    writeFileSync(file, `#!/bin/sh\necho python ${version}\n`);
    chmodSync(file, 0o755);
    return file;
  };
  const env = (extra) => ({ PATH: dir, ...extra });
  fake("python3", "3.12.3");
  assert.match(
    findPython(env()).error,
    /no Python 3\.13 found \(tried python3\.13: not found, python3: 3\.12\.3\).*AGENTIC_UI_PYTHON/,
  );
  fake("python3", "3.13.2");
  assert.deepEqual(findPython(env()), { python: "python3", version: "3.13.2" });
  fake("python3.13", "3.13.5");
  assert.deepEqual(findPython(env()), { python: "python3.13", version: "3.13.5" });
  const mine = fake("my-python", "3.13.9");
  assert.deepEqual(findPython(env({ AGENTIC_UI_PYTHON: mine })), {
    python: mine,
    version: "3.13.9",
  });
});

test("[DEC-057, SV-C18] the children's env is the project-local one from workflow-env.sh, from a bare env", () => {
  const env = projectEnv(root, { PATH: process.env.PATH, HOME: "/nonexistent-home" });
  const there = Object.keys(env).filter((name) => /^(TMPDIR|VP_HOME|XDG_\w+_HOME)$/.test(name));
  assert.equal(there.length, 6, there.join());
  for (const name of there) assert.ok(env[name].startsWith(join(root, "WORKFLOW") + "/"), name);
  assert.equal(env.HOME, "/nonexistent-home");
  assert.equal(env._, undefined); // bash's "last command" is not passed on
  // workflow-env.sh prepends WORKFLOW/tools/<os>-<arch>/bin unless PATH already has it (e.g. under pnpm run).
  assert.ok(
    env.PATH.split(":").some((dir) => /\/WORKFLOW\/tools\/[^/]+-[^/]+\/bin$/.test(dir)),
    env.PATH,
  );
});

test("[DEC-057] a stop request (Ctrl+C) stops both children and everything they started; exit 0", async () => {
  const { promise: stop, resolve: requestStop } = Promise.withResolvers();
  const { promise: isReady, resolve: onReady } = Promise.withResolvers();
  const { done, lines, pids } = run(await fakes(["serve"]), stop, { onReady });
  try {
    await isReady;
    assert.equal(pids().length, 6, lines.join("\n")); // 2 children, 2 workers, 2 detached grandchildren
    requestStop();
    assert.equal(await done, 0);
    assert.deepEqual(await survivors(pids()), [], lines.join("\n"));
    assert.ok(lines.includes("stopped"), lines.join("\n"));
  } finally {
    killAll(pids());
  }
});

test("[DEC-057] a server that dies stops the web; the helper exits with its code and prints its last lines", async () => {
  const { done, lines, pids } = run(await fakes(["die-after", "1500", "3"]), new Promise(() => {}));
  try {
    assert.equal(await done, 3);
    const text = lines.join("\n");
    assert.match(
      text,
      /the agent server exited \(code 3\); its last log lines:\n {2}worker \d+\n {2}grandchild \d+\n[^]*fake child: boom/,
    );
    assert.match(text, /web started/);
    assert.deepEqual(await survivors(pids()), [], text);
  } finally {
    killAll(pids());
  }
});

test("[DEC-057] a server that cannot start: its code, its output, the web is never started", async () => {
  const { done, lines, pids } = run(await fakes(["die-now", "4"]), new Promise(() => {}));
  try {
    assert.equal(await done, 4);
    assert.match(lines.join("\n"), /the agent server exited \(code 4\)[^]*cannot start/);
    assert.doesNotMatch(lines.join("\n"), /web started/);
  } finally {
    killAll(pids());
  }
});

test("[DEC-057] a child that ignores SIGTERM is killed after the grace time, with its whole group", async () => {
  const port = await freePort();
  const lines = [];
  const spec = { name: "stubborn", cmd: process.execPath, cwd: root, env: process.env };
  const child = startChild({ ...spec, args: [FAKE, String(port), "ignore-term"] }, (line) =>
    lines.push(line),
  );
  try {
    while (!lines.some((line) => line.includes("listening")))
      await new Promise((r) => setTimeout(r, 50));
    const started = Date.now();
    await stopChild(child, 400);
    assert.ok(Date.now() - started >= 400);
    assert.equal(groupAlive(child.pid), false);
    assert.equal((await child.exited).signal, "SIGKILL");
  } finally {
    killAll([child.pid]);
  }
});

test("[DEC-057] a port is handed out once per ten minutes across the suites running in parallel", async () => {
  const ports = await Promise.all(Array.from({ length: 40 }, freePort));
  assert.equal(new Set(ports).size, ports.length, ports.join(" "));
  const reservations = join(root, "WORKFLOW", "tmp", "ports");
  for (const port of ports) assert.ok(statSync(join(reservations, String(port))).isDirectory());
  assert.equal(reservePort(ports[0]), false, "a fresh reservation holds");
  const stale = new Date(Date.now() - 11 * 60_000);
  utimesSync(join(reservations, String(ports[0])), stale, stale);
  assert.equal(reservePort(ports[0]), true, "a reservation older than ten minutes is taken again");
});

test("[A4-A07] the first run creates only the default config and names the file it created, then goes on", () => {
  const fakeRoot = tmp();
  const code = `import(${JSON.stringify(HELPER)}).then(async (m) => (process.exitCode = await m.main([], ${JSON.stringify(fakeRoot)})))`;
  const first = spawnSync(process.execPath, ["-e", code], { encoding: "utf8" });
  assert.ok(
    first.stdout.startsWith(
      `dev: created ${LOCAL_CONFIG} from the example\ndev: ${editMessage(LOCAL_CONFIG)}\n`,
    ),
    first.stdout,
  );
  assert.notEqual(first.status, 0, "a stand-in root without the server cannot go on: it says so");
  assert.equal(
    readFileSync(join(fakeRoot, LOCAL_CONFIG), "utf8"),
    localConfigText(readFileSync(EXAMPLE, "utf8")),
  );
});
