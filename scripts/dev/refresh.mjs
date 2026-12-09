/**
 * The contract refresh of `pnpm dev` (ATOMIC-FIX4 C): the playground's dev server regenerates atomic's
 * contract files (the installed atomic-a2ui's dist/{catalog.json,prompt.md,contract-version.json}) when a schema is edited
 * (apps/playground/scripts/dev-contract.ts). The agent server serves the data it was synced with, so when these
 * files change the helper syncs the server's data again (apps/agent-server/scripts/sync_data.mjs, the step of
 * `pnpm build`) and restarts the server: its `contractVersion` follows the page's within about a second.
 */
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { atomicDir, atomicDist } from "../atomic-dir.mjs";

export const CONTRACT_FILES = ["catalog.json", "prompt.md", "contract-version.json"];
export const POLL_MS = 300;

/** Where the installed atomic-a2ui builds its contract files. */
export const contractDir = atomicDist;

/** One hash of the three files' text; "" while one of them is missing (a build is rewriting them). */
export function contractStamp(dir) {
  const hash = createHash("sha256");
  try {
    for (const name of CONTRACT_FILES) hash.update(name).update(readFileSync(join(dir, name)));
  } catch {
    return "";
  }
  return hash.digest("hex");
}

/** The `contractVersion` in `dir`, or undefined. */
export function contractVersionIn(dir) {
  try {
    return JSON.parse(readFileSync(join(dir, "contract-version.json"), "utf8")).contractVersion;
  } catch {
    return undefined;
  }
}

/**
 * Polls the three files' content every `intervalMs` (a stat or fs.watch based watcher is not dependable on every
 * file system) and calls `onChange()` once a changed content has stayed the same for one more poll: the files are
 * written one after the other, and a half-written set is not a contract. Returns the function that stops it.
 */
export function watchContract({ dir, intervalMs = POLL_MS, onChange }) {
  let known = contractStamp(dir);
  let candidate;
  const timer = setInterval(() => {
    const now = contractStamp(dir);
    if (now === "" || now === known) {
      candidate = undefined;
      return;
    }
    if (now !== candidate) {
      candidate = now;
      return;
    }
    known = now;
    candidate = undefined;
    onChange();
  }, intervalMs);
  return () => clearInterval(timer);
}

/** Runs the server's data sync (it prints one line); rejects with its stderr. */
export const syncServerData = (root, env) =>
  new Promise((resolve, reject) => {
    execFile(
      process.execPath,
      [join(root, "apps", "agent-server", "scripts", "sync_data.mjs")],
      { cwd: root, env: { ...env, ATOMIC_A2UI_DIR: atomicDir(root) }, encoding: "utf8" },
      (error, stdout, stderr) =>
        error ? reject(new Error(stderr.trim() || error.message)) : resolve(stdout.trim()),
    );
  });
