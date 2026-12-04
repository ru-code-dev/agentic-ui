// ROUND §12: the prefixes and the env `pnpm dev` gives its children. Run: node --test scripts/dev/output.test.mjs
import assert from "node:assert/strict";
import { test } from "node:test";
import { startChild } from "./children.mjs";
import { childOutputEnv, colourOn, prefixes, tagged } from "./output.mjs";

const tty = { isTTY: true };
const pipe = { isTTY: false };

test("[DEC-057] the server prefix is [server] in cyan, the web prefix [web] in magenta; plain without colour", () => {
  assert.deepEqual(prefixes(true), {
    server: "\x1b[36m[server]\x1b[0m",
    web: "\x1b[35m[web]\x1b[0m",
  });
  assert.deepEqual(prefixes(false), { server: "[server]", web: "[web]" });
  assert.equal(tagged("x", 31, true), "\x1b[31m[x]\x1b[0m");
});

test("[DEC-057] colour: a terminal turns it on, NO_COLOR always wins, FORCE_COLOR turns it on through a pipe (0 = off)", () => {
  assert.equal(colourOn({}, tty), true);
  assert.equal(colourOn({}, pipe), false);
  assert.equal(colourOn({ FORCE_COLOR: "1" }, pipe), true);
  assert.equal(colourOn({ FORCE_COLOR: "0" }, tty), false);
  assert.equal(colourOn({ NO_COLOR: "1" }, tty), false);
  assert.equal(colourOn({ NO_COLOR: "1", FORCE_COLOR: "1" }, tty), false);
  assert.equal(colourOn({ NO_COLOR: "" }, tty), true, "an empty NO_COLOR is not set");
});

test("[DEC-057] the children get the pretty log format and, while the output is coloured, FORCE_COLOR=1", () => {
  assert.deepEqual(childOutputEnv({}, true), {
    AGENTIC_UI_LOG_FORMAT: "pretty",
    FORCE_COLOR: "1",
  });
  assert.deepEqual(childOutputEnv({}, false), { AGENTIC_UI_LOG_FORMAT: "pretty" });
  assert.deepEqual(childOutputEnv({ NO_COLOR: "1" }, true), { AGENTIC_UI_LOG_FORMAT: "pretty" });
  assert.deepEqual(childOutputEnv({ FORCE_COLOR: "2" }, true), { AGENTIC_UI_LOG_FORMAT: "pretty" });
  assert.deepEqual(childOutputEnv({ AGENTIC_UI_LOG_FORMAT: "json" }, false), {
    AGENTIC_UI_LOG_FORMAT: "json",
  });
});

test("[DEC-057] every line of a child starts with its prefix, whole lines only", async () => {
  const lines = [];
  const code =
    'process.stdout.write("one\\ntw"); process.stderr.write("err\\n"); setTimeout(() => process.stdout.write("o\\n"), 50)';
  const child = startChild(
    {
      name: "agent server",
      prefix: "[server]",
      cmd: process.execPath,
      args: ["-e", code],
      cwd: ".",
      env: process.env,
    },
    (line) => lines.push(line),
  );
  assert.deepEqual(await child.exited, { code: 0, signal: null });
  assert.deepEqual(lines.toSorted(), ["[server] err", "[server] one", "[server] two"]);
  const plain = [];
  const named = startChild(
    {
      name: "web",
      cmd: process.execPath,
      args: ["-e", 'console.log("x")'],
      cwd: ".",
      env: process.env,
    },
    (line) => plain.push(line),
  );
  await named.exited;
  assert.deepEqual(plain, ["[web] x"]);
});
