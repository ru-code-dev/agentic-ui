/**
 * The Node proof (`pnpm check:node22`, a step of `pnpm check`; ROUND §6): what the owner runs after `pnpm i` works on
 * Node 22.16 with no Python on PATH and nothing sourced. A fresh copy of the tracked and new files of the working
 * tree (no `node_modules`, no build output) in WORKFLOW/tmp, deleted afterwards (also after a failure); every command
 * runs on the project-local Node 22.16 in a clean env (`cleanEnv`: the system's TMPDIR, a scratch HOME, no
 * workflow-env.sh redirects, only the pnpm store location kept; scripts/node22/run.mjs):`pnpm install --frozen-lockfile` (offline, from the
 * project's store; its output has no warning, P-12), `pnpm build` (which says in one line that the server's Python-made files are skipped and writes
 * none of them), `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm fmt:check`, and
 * `pnpm dev`, which with no Python 3.13 still serves the playground (P-14; scripts/node22/dev.mjs). No step prints a
 * warning or an "experimental" notice (P-12, P-13).
 * Usage: node scripts/node22/proof.mjs
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { findPython } from "../dev/python.mjs";
import { SKIP_PREFIX } from "../server-artifacts.mjs";
import { devWithoutPython } from "./dev.mjs";
import { node22, ownerEnv, root, runner } from "./run.mjs";
import { BUILT, copyTree, PYTHON_OUTPUTS, warningLines } from "./tree.mjs";

async function main() {
  const scratch = mkdtempSync(join(root, "WORKFLOW", "tmp", "node22-"));
  try {
    const proofEnv = ownerEnv(join(scratch, "home"));
    const python = findPython(proofEnv);
    if (python.error === undefined)
      throw new Error(`a Python 3.13 is on PATH (${python.python}): the proof runs without one`);
    const { step, pnpm } = runner("node22", proofEnv);
    const version = step("node -v", node22, ["-v"], root).trim();
    if (version !== "v22.16.0") throw new Error(`the proof's node is ${version}, not v22.16.0`);
    const clone = join(scratch, "clone");
    copyTree(root, clone);
    const git = (...args) =>
      execFileSync(
        "git",
        ["-c", "user.name=proof", "-c", "user.email=proof@example.invalid", ...args],
        { cwd: clone },
      );
    git("init", "-q");
    git("add", "-A");
    git("commit", "-qm", "the working tree");
    const installed = pnpm(
      "pnpm install --frozen-lockfile",
      clone,
      "install",
      "--frozen-lockfile",
      "--offline",
    );
    const built = pnpm("pnpm build", clone, "run", "build");
    const skipped = built.split("\n").filter((line) => line.startsWith(SKIP_PREFIX));
    if (skipped.length !== 1)
      throw new Error(
        `pnpm build printed ${skipped.length} "skipped" lines, one expected:\n${built}`,
      );
    const missing = BUILT.filter((file) => !existsSync(join(clone, file)));
    if (missing.length > 0) throw new Error(`pnpm build did not write ${missing.join(", ")}`);
    const written = PYTHON_OUTPUTS.filter((file) => existsSync(join(clone, file)));
    if (written.length > 0)
      throw new Error(`pnpm build without Python wrote ${written.join(", ")}`);
    const outputs = [installed, built];
    for (const script of ["lint", "typecheck", "test", "fmt:check"]) {
      const output = pnpm(`pnpm ${script}`, clone, "run", script);
      if (script !== "test") outputs.push(output);
    }
    const warnings = outputs.flatMap(warningLines);
    if (warnings.length > 0) throw new Error(`warnings:\n${warnings.join("\n")}`);
    const started = Date.now();
    await devWithoutPython(clone, proofEnv);
    console.log(
      `node22: ok pnpm dev without Python (${Math.round((Date.now() - started) / 1000)} s)`,
    );
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}

const started = Date.now();
try {
  await main();
  console.log(`node22 proof ok (${Math.round((Date.now() - started) / 1000)} s)`);
} catch (error) {
  console.error(`node22 proof FAILED: ${error.message}`);
  process.exitCode = 1;
}
