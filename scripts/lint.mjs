/**
 * `pnpm lint`: the repo's oxlint config lints everything except the workspace packages that carry an
 * `.oxlintrc.json` of their own (atomic-a2ui is standalone); each of those runs its own `lint` script.
 * Usage: node scripts/lint.mjs   (exit 1 when any run fails)
 */
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

/** Absolute folders of the workspace packages and apps that lint themselves. */
export function ownConfigPackages(root) {
  return ["packages", "apps"].flatMap((group) => {
    const base = join(root, group);
    if (!existsSync(base)) return [];
    return readdirSync(base)
      .map((name) => join(base, name))
      .filter(
        (dir) => existsSync(join(dir, "package.json")) && existsSync(join(dir, ".oxlintrc.json")),
      );
  });
}

const root = fileURLToPath(new URL("..", import.meta.url));
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const own = ownConfigPackages(root);
  const rootRun = [
    "vp",
    [
      "lint",
      "-c",
      ".oxlintrc.json",
      "--deny-warnings",
      "--report-unused-disable-directives",
    ].concat(own.flatMap((dir) => ["--ignore-pattern", `${dir.slice(root.length)}/**`])),
    root,
  ];
  const runs = [rootRun, ...own.map((dir) => ["pnpm", ["run", "lint"], dir])];
  const failed = runs.filter(
    ([bin, args, cwd]) => spawnSync(bin, args, { cwd, stdio: "inherit" }).status !== 0,
  );
  process.exit(failed.length === 0 ? 0 : 1);
}
