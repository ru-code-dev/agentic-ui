/**
 * DEC-099: the packages' dist is what the server reads (atomic's catalog.json, prompt.md, contract-version.json) and
 * what a build or the unit tests use. A fresh clone has none, so `pnpm dev` and `pnpm dev` build the packages
 * first, but only while a dist is missing: the dev server reads the packages' source (apps/playground/scripts/
 * dev-source.ts) and regenerates atomic's data files itself (dev-contract.ts); `pnpm build` rebuilds every dist.
 * Usage: node scripts/build-missing-packages.mjs   (exit code of the build, 0 when nothing was missing)
 */
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

/** Builds every `packages/*` when one has no dist; the exit code (a killed build counts as 1). */
export function buildMissingPackages(root, env, log) {
  const missing = readdirSync(join(root, "packages"), { withFileTypes: true }).some(
    (entry) => entry.isDirectory() && !existsSync(join(root, "packages", entry.name, "dist")),
  );
  if (!missing) return 0;
  log("building the packages (a dist is missing)");
  const vp = join(root, "node_modules", ".bin", "vp");
  const build = spawnSync(vp, ["run", "--filter", "./packages/*", "build"], {
    cwd: root,
    env,
    stdio: "inherit",
  });
  return build.status ?? 1;
}

if (process.argv[1] === fileURLToPath(import.meta.url))
  process.exitCode = buildMissingPackages(
    fileURLToPath(new URL("..", import.meta.url)),
    process.env,
    (line) => console.log(line),
  );
