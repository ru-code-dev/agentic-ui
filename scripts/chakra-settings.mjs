/**
 * The Chakra UI v1 install settings (peer rules, the Vite override and extension, the patches and the patch files, the
 * supported architectures) exist twice: in the root `pnpm-workspace.yaml` for the monorepo and in `atomic-a2ui`'s
 * `pnpm-workspace.yaml` + `patches/` for atomic as a project of its own (pnpm reads only the root's inside the
 * monorepo, so atomic's file raises no warning there). Each side must be installable alone, so the
 * copies stay; `settingsDrift` names every difference. atomic is read through its installed package (the folder
 * `node_modules/atomic-a2ui` points to), never by a path into the repo.
 */
import { existsSync, readFileSync } from "node:fs";
import { isDeepStrictEqual } from "node:util";
import { join } from "node:path";
import { parse } from "yaml";
import { atomicDir } from "./atomic-dir.mjs";

const SHARED = [
  "peerDependencyRules",
  "packageExtensions",
  "patchedDependencies",
  "supportedArchitectures",
];
/** Overrides only atomic's own lockfile needs (the monorepo's lockfile pins what it resolves itself). */
export const STANDALONE_ONLY_OVERRIDES = ["@a2ui/markdown-it"];

const without = (record, names) =>
  Object.fromEntries(Object.entries(record ?? {}).filter(([name]) => !names.includes(name)));

/** One line per difference between the root's settings and atomic's; empty when they agree. */
export function settingsDrift(root) {
  const dir = atomicDir(root);
  const monorepo = parse(readFileSync(join(root, "pnpm-workspace.yaml"), "utf8"));
  const atomic = parse(readFileSync(join(dir, "pnpm-workspace.yaml"), "utf8"));
  const drift = [];
  for (const key of SHARED)
    if (!isDeepStrictEqual(monorepo[key], atomic[key]))
      drift.push(`${key}: pnpm-workspace.yaml and atomic-a2ui's pnpm-workspace.yaml differ`);
  if (!isDeepStrictEqual(monorepo.overrides, without(atomic.overrides, STANDALONE_ONLY_OVERRIDES)))
    drift.push("overrides: pnpm-workspace.yaml and atomic-a2ui's pnpm-workspace.yaml differ");
  if (monorepo.strictPeerDependencies !== atomic.strictPeerDependencies)
    drift.push(
      "strictPeerDependencies: pnpm-workspace.yaml and atomic-a2ui's pnpm-workspace.yaml differ",
    );
  for (const file of Object.values(atomic.patchedDependencies ?? {})) {
    const [mine, theirs] = [join(root, file), join(dir, file)];
    if (!existsSync(mine) || !existsSync(theirs))
      drift.push(`${file}: missing in the root or in atomic-a2ui`);
    else if (!readFileSync(mine).equals(readFileSync(theirs)))
      drift.push(`${file}: the root's patch file and atomic-a2ui's differ`);
  }
  return drift;
}
