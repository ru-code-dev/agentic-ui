/**
 * The agent server's Python-made build outputs (SV-C1: Python 3.13 standard library; DEC-034 / SV-C23): the validator
 * cases, `fallback.json`, `SERVER-CONTRACT.md` (generate), the `.pyz` (pyz) and `handover/`, which copies all of them
 * (handover). `pnpm build` runs `build`: with a Python 3.13 on PATH (or `$AGENTIC_UI_PYTHON`) every step, without
 * one a single line saying what was skipped and why, exit 0 (everything JavaScript is built by then). `generate` and
 * `pyz` need the Python and say so when it is missing.
 * Usage: node scripts/server-artifacts.mjs [build | generate | pyz [build_pyz.py args…]]
 */
import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { findPython } from "./dev/python.mjs";

const SERVER = join("apps", "agent-server");

/** `generate`: every file the server writes from the contract, in the order they are produced. */
export const GENERATE = [
  { args: ["-m", "tests.agreement.validator_cases", "--write"], env: {} },
  {
    args: ["-m", "agentic_ui_server.conversation.fallback", "--write"],
    env: { PYTHONPATH: "src" },
  },
  { args: ["-m", "agentic_ui_server.http.contract_doc", "--write"], env: { PYTHONPATH: "src" } },
];

export const SKIP_PREFIX = "server artifacts skipped";

/** The one line of a `build` without a Python 3.13. */
export const skipLine = (why) =>
  `${SKIP_PREFIX} (the .pyz, fallback.json, SERVER-CONTRACT.md, the validator cases, handover/): ${why}`;

const MODES = ["build", "generate", "pyz"];

function run(command, args, { cwd, env }) {
  return spawnSync(command, args, { cwd, env, stdio: "inherit" }).status ?? 1;
}

/** The helper; resolves with its exit code. `out`/`err` take a line. */
export function main(argv, root, env = process.env, out = console.log, err = console.error) {
  const [mode = "build", ...rest] = argv;
  if (!MODES.includes(mode)) return (err(`usage: server-artifacts.mjs [${MODES.join(" | ")}]`), 2);
  const found = findPython(env);
  if (found.error) {
    if (mode === "build") return (out(skipLine(found.error)), 0);
    return (err(`server-artifacts ${mode}: ${found.error}`), 1);
  }
  const { python } = found;
  const server = join(root, SERVER);
  if (mode === "pyz")
    return run(python, [join(server, "scripts", "build_pyz.py"), ...rest], { cwd: root, env });
  for (const step of GENERATE) {
    const code = run(python, step.args, { cwd: server, env: { ...env, ...step.env } });
    if (code !== 0) return code;
  }
  if (mode === "generate") return 0;
  const pyz = run(python, [join(server, "scripts", "build_pyz.py")], { cwd: root, env });
  if (pyz !== 0) return pyz;
  return run(process.execPath, [join(root, "scripts", "handover", "write.mjs")], {
    cwd: root,
    env,
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url))
  process.exitCode = main(process.argv.slice(2), fileURLToPath(new URL("..", import.meta.url)));
