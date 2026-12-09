/**
 * The root commands that need more than `pnpm i` (`test:e2e`, `test:server`, `lint:python`, `fmt:python`, `check`, …)
 * run through here: it checks that each extra they use is installed, says exactly which script installs what is
 * missing, and runs the command in the project-local env (SV-C18: `scripts/workflow-env.sh`, read by the helper
 * itself, so the owner sources nothing and nothing is written outside the repo).
 * Extras: `python` (a Python 3.13), `ruff`, `playwright` (Chromium), `qwen` (the test qwen-code and its home),
 * `node22` (the project-local Node 22.16 the Node proof runs with); `all` = every one. All are installed by
 * `bash scripts/setup-extras.sh`.
 * Usage: node scripts/extras.mjs <extra[,extra…]> "<shell command>"
 */
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { projectEnv } from "./dev/env.mjs";
import { findPython } from "./dev/python.mjs";

const INSTALL = "run bash scripts/setup-extras.sh";
export const NODE22 = join("node-22.16", "bin", "node");

const hasRuff = (env) =>
  existsSync(join(env.WORKFLOW_TOOLS, "bin", "ruff")) ||
  spawnSync("ruff", ["--version"], { env, stdio: "ignore" }).status === 0;

const chromium = (env) => {
  const dir = env.PLAYWRIGHT_BROWSERS_PATH ?? join(env.XDG_CACHE_HOME, "ms-playwright");
  return existsSync(dir) && readdirSync(dir).some((name) => name.startsWith("chromium"));
};

/** What each extra is and how to tell it is there: `check(env)` is true when installed. */
export const EXTRAS = {
  python: { what: "Python 3.13", check: (env) => findPython(env).error === undefined },
  ruff: { what: "ruff", check: hasRuff },
  playwright: { what: "Playwright Chromium", check: chromium },
  qwen: {
    what: "the test qwen-code",
    check: (env) =>
      existsSync(env.AGENTIC_UI_TEST_QWEN_CLI) &&
      existsSync(join(env.AGENTIC_UI_TEST_QWEN_HOME, ".qwen", "settings.json")),
  },
  node22: {
    what: "Node 22.16",
    check: (env) => existsSync(join(env.WORKFLOW_TOOLS, NODE22)),
  },
};

/** The extras named by `list` (`a,b` or `all`); an unknown name throws. */
export function parseNeeds(list) {
  if (list === "all") return Object.keys(EXTRAS);
  return list.split(",").map((name) => {
    if (!(name in EXTRAS)) throw new Error(`unknown extra "${name}" (${Object.keys(EXTRAS)})`);
    return name;
  });
}

/** The helper; resolves with its exit code. */
export function main(argv, root, base = process.env) {
  const [list, command] = argv;
  if (argv.length !== 2) return (console.error("usage: extras.mjs <extra[,extra…]> <command>"), 2);
  let needs;
  try {
    needs = parseNeeds(list);
  } catch (error) {
    return (console.error(error.message), 2);
  }
  const env = projectEnv(root, base);
  const missing = needs.filter((name) => !EXTRAS[name].check(env));
  const label = base.npm_lifecycle_event ? `pnpm ${base.npm_lifecycle_event}` : command;
  for (const name of missing) console.error(`${label}: needs ${EXTRAS[name].what}: ${INSTALL}`);
  if (missing.length > 0) return 1;
  return spawnSync(command, { cwd: root, env, shell: true, stdio: "inherit" }).status ?? 1;
}

if (process.argv[1] === fileURLToPath(import.meta.url))
  process.exitCode = main(process.argv.slice(2), fileURLToPath(new URL("..", import.meta.url)));
