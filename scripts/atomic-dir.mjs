/**
 * Where `atomic-a2ui` lives: the monorepo uses it only as an installed dependency, so its folder is wherever the
 * root's `node_modules/atomic-a2ui` link points (the workspace folder). With the local switch of `.pnpmfile.cjs` on,
 * it is the outside folder the switch names: the install holds hard links of it, the dev tools read the folder itself.
 */
import { existsSync, realpathSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";

export const atomicDir = (root) => {
  const pnpmfile = join(root, ".pnpmfile.cjs");
  const local = existsSync(pnpmfile)
    ? createRequire(pnpmfile)(pnpmfile).localPackages["atomic-a2ui"]
    : undefined;
  return local ?? realpathSync(join(root, "node_modules", "atomic-a2ui"));
};

/** The folder atomic builds its contract files (catalog.json, prompt.md, contract-version.json) into. */
export const atomicDist = (root) => join(atomicDir(root), "dist");
