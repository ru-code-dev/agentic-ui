/**
 * One way the monorepo consumes atomic-a2ui from outside it (a phase of proof.mjs): the manifests naming atomic point
 * at `spec` (`file:<tarball>`), or the local switch of `.pnpmfile.cjs` is turned on for `local` (the outside folder,
 * installed as `file:`); the workspace leaves atomic's own folder out, and what reads atomic is rebuilt and tested;
 * the files and the switch are put back in a `finally`, also after a failure.
 */
import { readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { atomicDir } from "../atomic-dir.mjs";
import { duplicatedPackages } from "./copies.mjs";
import {
  manifestsUsingAtomic,
  manifestWith,
  restore,
  snapshot,
  withoutWorkspacePackage,
  workspaceRelative,
} from "./link.mjs";
import { node, pnpm, root } from "./run.mjs";

export const { switchPath } = createRequire(import.meta.url)("../../.pnpmfile.cjs");
const NO_PURGE = "--config.confirmModulesPurge=false";
const BUILD = ["exec", "vp", "run", "--filter", "./packages/*", "--filter", "./apps/*", "build"];
const TEST = ["exec", "vp", "run", "--filter", "./packages/*", "--filter", "./apps/*", "test"];

/** Puts the files and the switch of an earlier phase (or a killed run) back and reinstalls the workspace; true when there was something to put back. */
export function putBack() {
  if (restore(root).length === 0) return false;
  rmSync(switchPath, { force: true });
  pnpm("restore the workspace install", root, "install", "--frozen-lockfile", NO_PURGE);
  return true;
}

/**
 * Installs atomic as `spec` (a tarball) or from `local` (the switch) and runs what reads it: the packages' and the playground's tests and builds, one copy of
 * every package in the playground's bundle, the agent server's data sync and the agreement suites; with `dev`, also `pnpm dev` in a browser (hot reload of an atomic source edit).
 */
export function consume({ label, spec, local, scratch, dev }) {
  const manifests = spec === undefined ? [] : manifestsUsingAtomic(root);
  const files = [...manifests, "pnpm-workspace.yaml", "pnpm-lock.yaml"];
  if (!snapshot(root, files))
    throw new Error("WORKFLOW/tmp/standalone-backup exists: an earlier run did not finish");
  try {
    for (const file of manifests)
      writeFileSync(join(root, file), manifestWith(readFileSync(join(root, file), "utf8"), spec));
    const workspace = join(root, "pnpm-workspace.yaml");
    const exclude = workspaceRelative(root, atomicDir(root));
    writeFileSync(workspace, withoutWorkspacePackage(readFileSync(workspace, "utf8"), exclude));
    if (local !== undefined) symlinkSync(local, switchPath, "dir");
    pnpm(`${label}: pnpm install`, root, "install", "--frozen-lockfile=false", NO_PURGE);
    pnpm(`${label}: build packages and playground`, root, ...BUILD);
    pnpm(`${label}: tests of the packages and the playground`, root, ...TEST);
    const bundle = join(scratch, `${label}-bundle`);
    pnpm(
      `${label}: playground bundle with source maps`,
      join(root, "apps", "playground"),
      "exec",
      "vp",
      "build",
      "--sourcemap",
      "--outDir",
      bundle,
      "--emptyOutDir",
    );
    const duplicates = duplicatedPackages(bundle);
    if (duplicates.length > 0)
      throw new Error(`${label}: a package is bundled from two folders:\n${duplicates.join("\n")}`);
    console.log(`standalone: ok ${label}: one copy of every package in the bundle`);
    node(`${label}: the agent server's data sync`, root, "apps/agent-server/scripts/sync_data.mjs");
    pnpm(`${label}: server agreement suites`, root, "run", "check:server-agreement");
    if (dev)
      node(
        `${label}: pnpm dev in a browser (hot reload of an edit in the outside folder)`,
        root,
        "--test",
        "--test-concurrency=1",
        "scripts/dev/refresh-smoke.test.mjs",
      );
  } finally {
    rmSync(switchPath, { force: true });
    putBack();
  }
}
