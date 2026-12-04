// SV-C18 + ROUND §6: the commands that need an extra (`test:e2e`, `test:server`, `lint:python`, `fmt:python`, `check`)
// say which script installs what is missing, and run in the project-local env without the user sourcing anything.
// The plain commands (`build`, `lint`, `typecheck`, `test`, `fmt`, `dev`) have no guard in front of them.
// Run: node --test scripts/extras.test.mjs
import assert from "node:assert/strict";
import {
  chmodSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { projectEnv } from "./dev/env.mjs";
import { EXTRAS, main, NODE22, parseNeeds } from "./extras.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const base = { PATH: `${dirname(process.execPath)}:/usr/bin:/bin`, HOME: "/nonexistent-home" };

/** A copy of the env script in a temp repo: its WORKFLOW/ is empty, so no extra is installed. */
function emptyRepo() {
  const dir = mkdtempSync(join(root, "WORKFLOW", "tmp", "extras-"));
  mkdirSync(join(dir, "scripts"));
  copyFileSync(join(root, "scripts", "workflow-env.sh"), join(dir, "scripts", "workflow-env.sh"));
  return dir;
}

const stub = (file, body = "") => {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, `#!/bin/sh\n${body}\n`);
  chmodSync(file, 0o755);
};

/** Runs `main` with console.error collected: `{ code, said }`. */
function run(argv, repo, env = base) {
  const said = [];
  const original = console.error;
  console.error = (line) => said.push(line);
  try {
    return { code: main(argv, repo, env), said };
  } finally {
    console.error = original;
  }
}

test("[R2-EXTRAS, SV-C18] a missing extra is named with the script that installs it; the command does not run", () => {
  const repo = emptyRepo();
  try {
    const marker = join(repo, "ran");
    const { code, said } = run(["all", `touch ${marker}`], repo, {
      ...base,
      npm_lifecycle_event: "test:e2e",
    });
    assert.equal(code, 1);
    assert.deepEqual(
      said,
      Object.values(EXTRAS).map(
        ({ what }) => `pnpm test:e2e: needs ${what}: run bash scripts/setup-extras.sh`,
      ),
    );
    assert.equal(run(["python", `touch ${marker}`], repo).code, 1);
    assert.throws(() => readFileSync(marker), /ENOENT/);
  } finally {
    rmSync(repo, { recursive: true, force: true });
  }
});

test("[R2-EXTRAS, SV-C18] with the extras installed the command runs in the project-local env, its exit code is returned", () => {
  const repo = emptyRepo();
  try {
    const tools = projectEnv(repo, base).WORKFLOW_TOOLS;
    assert.ok(tools.startsWith(join(repo, "WORKFLOW")), tools);
    stub(join(tools, "bin", "python3.13"), "echo python 3.13.1");
    stub(join(tools, "bin", "ruff"));
    stub(join(tools, NODE22));
    mkdirSync(join(repo, "WORKFLOW", "cache", "xdg", "ms-playwright", "chromium-1"), {
      recursive: true,
    });
    stub(join(tools, "qwen-code", "dist", "cli.js"));
    stub(join(repo, "WORKFLOW", "qwen-home", ".qwen", "settings.json"));
    const out = join(repo, "env.txt");
    const ok = run(["all", `echo "$TMPDIR $XDG_CACHE_HOME $VP_HOME" > ${out}`], repo);
    assert.deepEqual(ok, { code: 0, said: [] });
    const [tmp, cache, vp] = readFileSync(out, "utf8").trim().split(" ");
    for (const dir of [tmp, cache, vp]) assert.ok(dir.startsWith(join(repo, "WORKFLOW")), dir);
    assert.equal(run(["ruff", "exit 7"], repo).code, 7);
  } finally {
    rmSync(repo, { recursive: true, force: true });
  }
});

test("[SV-C18] the extras are named by a list or all; an unknown name or a wrong call is a usage error", () => {
  assert.deepEqual(parseNeeds("python,ruff"), ["python", "ruff"]);
  assert.deepEqual(parseNeeds("all"), Object.keys(EXTRAS));
  assert.throws(() => parseNeeds("cobol"), /unknown extra "cobol"/);
  const repo = emptyRepo();
  try {
    assert.equal(run(["cobol", "true"], repo).code, 2);
    assert.equal(run(["python"], repo).code, 2);
  } finally {
    rmSync(repo, { recursive: true, force: true });
  }
});

test("[R2-EXTRAS, SV-C18, DEC-057] the plain commands have no guard; the ones that need an extra go through extras.mjs", () => {
  const { scripts } = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
  for (const name of ["build", "lint", "typecheck", "test", "fmt", "fmt:check", "dev"])
    assert.doesNotMatch(scripts[name], /workflow-guard|extras\.mjs/, name);
  const needs = {
    "test:e2e": "python,playwright",
    "test:server": "python,qwen",
    "test:integration": "python",
    "test:dev-refresh": "python,playwright",
    "lint:python": "ruff",
    "fmt:python": "ruff",
    check: "all",
  };
  for (const [name, list] of Object.entries(needs))
    assert.ok(scripts[name].startsWith(`node scripts/extras.mjs ${list} `), name);
});

test("[R2-EXTRAS] every test file a root script names exists (node --test skips a missing path without a word)", () => {
  const { scripts } = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
  const named = Object.values(scripts)
    .flatMap((command) => command.match(/scripts\/[\w/.-]+\.test\.mjs/g) ?? [])
    .filter((file) => !file.includes("*"));
  assert.ok(named.length > 20, named.length);
  assert.deepEqual(
    named.filter((file) => !existsSync(join(root, file))),
    [],
  );
});
