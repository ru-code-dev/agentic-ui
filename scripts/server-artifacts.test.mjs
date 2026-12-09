// DEC-034 / SV-C23 + ROUND §6: `pnpm build` makes the server's Python-made files when a Python 3.13 is there and says
// in one line that it skipped them when it is not; the validator cases and handover/ are `pnpm run handover`'s
// (NODE-SAFE: no referee runs in `pnpm build`). Run: node --test scripts/server-artifacts.test.mjs
import assert from "node:assert/strict";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { CASES, GENERATE, main, skipLine } from "./server-artifacts.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const scratch = () => mkdtempSync(join(root, "WORKFLOW", "tmp", "artifacts-"));

/** A `python` executable named `name` in `dir`: answers the version probe with `version`, logs every other call. */
function python(dir, name, version, log) {
  const file = join(dir, name);
  writeFileSync(
    file,
    `#!/bin/sh\ncase " $* " in *" -c "*) echo python ${version}; exit 0;; esac\n` +
      `echo "\${PWD##*/} PYTHONPATH=$PYTHONPATH $*" >> ${log}\n`,
  );
  chmodSync(file, 0o755);
}

/** A temp repo whose handover writer leaves a marker; `PATH` holds only the fake Pythons. */
function repo(version) {
  const dir = scratch();
  const bin = join(dir, "bin");
  mkdirSync(bin);
  mkdirSync(join(dir, "scripts", "handover"), { recursive: true });
  mkdirSync(join(dir, "apps", "agent-server"), { recursive: true });
  writeFileSync(
    join(dir, "scripts", "handover", "write.mjs"),
    `import { writeFileSync } from "node:fs";\nwriteFileSync(${JSON.stringify(join(dir, "handover-ran"))}, "");\n`,
  );
  const log = join(dir, "calls.log");
  python(bin, "python3", version, log);
  return { dir, log, env: { PATH: bin } };
}

const output = () => {
  const lines = [];
  return { lines, out: (line) => lines.push(line), err: (line) => lines.push(`ERR ${line}`) };
};

test("[R2-BUILD-NOPY, DEC-034, SV-C23] without a Python 3.13 `build` says in one line what it skipped and exits 0; nothing runs", () => {
  const { dir, log, env } = repo("3.12.3");
  try {
    const { lines, out, err } = output();
    assert.equal(main(["build"], dir, env, out, err), 0);
    assert.equal(lines.length, 1, lines.join("\n"));
    assert.equal(lines[0].startsWith(skipLine("")), true);
    assert.match(lines[0], /\.pyz.*fallback\.json.*SERVER-CONTRACT\.md\): no Python 3\.13 found/);
    assert.doesNotMatch(lines[0], /validator cases|handover/);
    assert.equal(existsSync(log) || existsSync(join(dir, "handover-ran")), false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("[DEC-034, SV-C23] `generate`, `pyz` and `handover` need the Python: a message and exit 1", () => {
  const { dir, env } = repo("3.12.3");
  try {
    for (const mode of ["generate", "pyz", "handover"]) {
      const { lines, out, err } = output();
      assert.equal(main([mode], dir, env, out, err), 1);
      assert.match(
        lines.join("\n"),
        new RegExp(`^ERR server-artifacts ${mode}: no Python 3\\.13 found`),
      );
    }
    const { lines, out, err } = output();
    assert.equal(main(["nope"], dir, env, out, err), 2);
    assert.match(lines[0], /usage/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("[DEC-034, SV-C23, NODE-SAFE] with a Python 3.13 `build` writes the generated files, then the pyz: no validator cases, no handover/", () => {
  const { dir, log, env } = repo("3.13.2");
  try {
    const { lines, out, err } = output();
    assert.equal(main(["build"], dir, env, out, err), 0);
    assert.deepEqual(lines, []);
    const calls = readFileSync(log, "utf8").trim().split("\n");
    assert.deepEqual(calls, [
      "agent-server PYTHONPATH=src -m agentic_ui_server.conversation.fallback --write",
      "agent-server PYTHONPATH=src -m agentic_ui_server.http.contract_doc --write",
      `${dir.split("/").pop()} PYTHONPATH= ${join(dir, "apps", "agent-server", "scripts", "build_pyz.py")}`,
    ]);
    assert.equal(existsSync(join(dir, "handover-ran")), false);
    assert.equal(GENERATE.length, 2);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("[DEC-034, SV-C23, NODE-SAFE] `handover` writes the validator cases (the referees), then the bundle", () => {
  const { dir, log, env } = repo("3.13.2");
  try {
    const { lines, out, err } = output();
    assert.equal(main(["handover"], dir, env, out, err), 0);
    assert.deepEqual(lines, []);
    assert.deepEqual(readFileSync(log, "utf8").trim().split("\n"), [
      "agent-server PYTHONPATH= -m tests.agreement.validator_cases --write",
    ]);
    assert.deepEqual(CASES.args, ["-m", "tests.agreement.validator_cases", "--write"]);
    assert.equal(existsSync(join(dir, "handover-ran")), true);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("[DEC-034] `generate` stops before the pyz; `pyz` passes its arguments on; `$AGENTIC_UI_PYTHON` is the only candidate", () => {
  const { dir, log, env } = repo("3.13.2");
  try {
    const { out, err } = output();
    assert.equal(main(["generate"], dir, env, out, err), 0);
    assert.equal(readFileSync(log, "utf8").trim().split("\n").length, 2);
    assert.equal(existsSync(join(dir, "handover-ran")), false);
    assert.equal(main(["pyz", "--out", "x.pyz"], dir, env, out, err), 0);
    assert.match(readFileSync(log, "utf8"), /build_pyz\.py --out x\.pyz\n$/);
    const wrong = { ...env, AGENTIC_UI_PYTHON: join(dir, "bin", "python3") };
    python(join(dir, "bin"), "python3", "3.12.3", log);
    assert.equal(main(["generate"], dir, wrong, out, err), 1);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("[DEC-034, SV-C23] the root `build` runs the packages, the data sync, then the server artifacts, in that order", () => {
  const { scripts } = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
  const steps = scripts.build.split(" && ");
  const order = ["--filter './apps/*' build", "sync_data.mjs", "server-artifacts.mjs"];
  const at = order.map((step) => steps.findIndex((s) => s.includes(step)));
  assert.deepEqual(
    at,
    at.toSorted((a, b) => a - b),
    scripts.build,
  );
  assert.ok(
    at.every((index) => index >= 0),
    scripts.build,
  );
  assert.equal(scripts["server:generate"], "node scripts/server-artifacts.mjs generate");
  assert.equal(scripts["server:build"], "node scripts/server-artifacts.mjs pyz");
  assert.ok(scripts.handover.includes("server-artifacts.mjs handover"), scripts.handover);
  assert.ok(!scripts.build.includes("handover"), scripts.build);
  const checks = scripts["check:steps"].split(" && ");
  assert.ok(checks.indexOf("vp run -w build") < checks.indexOf("vp run -w handover"));
  assert.ok(checks.indexOf("vp run -w handover") < checks.indexOf("vp run -w test:integration"));
});
