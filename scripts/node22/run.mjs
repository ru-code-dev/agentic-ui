/**
 * Process helpers of the two Node 22.16 proofs (`pnpm check:node22`, `pnpm check:standalone`): every command they run
 * has the project-local Node 22.16 first on PATH (`bash scripts/setup-extras.sh` installs it), so pnpm, vite-plus,
 * tsdown and every script run on the oldest Node the project supports, whichever Node started the proof. The owner-flow
 * steps (the Node proof, the standalone "alone" phase) run in `ownerEnv`, a clean env without the agents' redirects. A step runs
 * to its end; its output is kept in WORKFLOW/tmp/<prefix>-failure.log when it fails.
 */
import { spawnSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { delimiter, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { NODE22 } from "../extras.mjs";
import { cleanEnv } from "./tree.mjs";

export const root = fileURLToPath(new URL("../..", import.meta.url));

const tools = process.env.WORKFLOW_TOOLS;
if (tools === undefined)
  throw new Error("WORKFLOW_TOOLS is not set: run this through `pnpm check`");
/** The project-local Node 22.16 binary. */
export const node22 = join(tools, NODE22);
/** The env of every step: Node 22.16 first on PATH, no colour, CI mode for pnpm. */
export const env = {
  ...process.env,
  PATH: [dirname(node22), process.env.PATH].join(delimiter),
  CI: "true",
  NO_COLOR: "1",
};

/** The env of an owner-flow step (a clean env, see `cleanEnv`) with `home` as its HOME; the folder is created. */
export function ownerEnv(home) {
  mkdirSync(home, { recursive: true });
  return cleanEnv({
    base: process.env,
    home,
    nodeBin: dirname(node22),
    workflowDir: join(root, "WORKFLOW"),
  });
}

/** `{ step, pnpm, node }` logging as `<prefix>: ok <label>`; a step returns its stdout and stderr, a failure throws with the tail of the output. */
export function runner(prefix, runEnv = env) {
  const failureLog = join(root, "WORKFLOW", "tmp", `${prefix}-failure.log`);
  function step(label, command, argv, cwd) {
    const started = Date.now();
    const run = spawnSync(command, argv, {
      cwd,
      env: runEnv,
      encoding: "utf8",
      maxBuffer: 1 << 28,
    });
    const seconds = Math.round((Date.now() - started) / 1000);
    if (run.status === 0) {
      console.log(`${prefix}: ok ${label} (${seconds} s)`);
      return `${run.stdout}${run.stderr}`;
    }
    mkdirSync(join(root, "WORKFLOW", "tmp"), { recursive: true });
    writeFileSync(failureLog, `${run.stdout}${run.stderr}`);
    const tail = `${run.stdout}${run.stderr}`.trim().split("\n").slice(-60).join("\n");
    throw new Error(
      `${label} failed (exit ${run.status}, ${seconds} s; all output: ${failureLog}):\n${tail}`,
    );
  }
  return {
    step,
    pnpm: (label, cwd, ...argv) => step(label, "pnpm", argv, cwd),
    node: (label, cwd, ...argv) => step(label, node22, argv, cwd),
  };
}
