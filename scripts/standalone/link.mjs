/**
 * Helpers of the standalone proof (proof.mjs): the monorepo with `atomic-a2ui` taken from a folder outside it
 * (`file:`). The files the proof edits are copied to `WORKFLOW/tmp/standalone-backup/` first and put back by
 * `restore`, also when an earlier run died before it could (`restoreLeftover`).
 */
import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, relative } from "node:path";

const DEPENDENCY = /("atomic-a2ui"\s*:\s*)"workspace:[^"]*"/;

/** The repo-relative package.json files of the root and of every workspace package or app that lists `atomic-a2ui`. */
export function manifestsUsingAtomic(root) {
  const candidates = ["package.json"].concat(
    ["packages", "apps"].flatMap((group) =>
      existsSync(join(root, group))
        ? readdirSync(join(root, group)).map((name) => join(group, name, "package.json"))
        : [],
    ),
  );
  return candidates.filter(
    (file) =>
      existsSync(join(root, file)) && DEPENDENCY.test(readFileSync(join(root, file), "utf8")),
  );
}

/** `text` of a package.json with its `atomic-a2ui` dependency as `spec` (`file:<tarball>`). */
export const manifestWith = (text, spec) => text.replace(DEPENDENCY, `$1"${spec}"`);

/** `pnpm-workspace.yaml` text without the workspace package folder `relativeDir` (used through the link): the exclusion is the last pattern, as vp reads them in order. */
export const withoutWorkspacePackage = (text, relativeDir) =>
  text.replace(/^(packages:\n(?:[ \t]+- .*\n)+)/m, `$1  - "!${relativeDir}"\n`);

const backupDir = (root) => join(root, "WORKFLOW", "tmp", "standalone-backup");

/** Copies `files` (repo-relative) aside; false when a backup of an earlier run is still there. */
export function snapshot(root, files) {
  const dir = backupDir(root);
  if (existsSync(dir)) return false;
  for (const file of files) {
    mkdirSync(dirname(join(dir, file)), { recursive: true });
    cpSync(join(root, file), join(dir, file));
  }
  writeFileSync(join(dir, "files.json"), JSON.stringify(files));
  return true;
}

/** Puts the snapshot's files back and drops it; the restored files, none when there is no snapshot. */
export function restore(root) {
  const dir = backupDir(root);
  if (!existsSync(join(dir, "files.json"))) return [];
  const files = JSON.parse(readFileSync(join(dir, "files.json"), "utf8"));
  for (const file of files) cpSync(join(dir, file), join(root, file));
  rmSync(dir, { recursive: true, force: true });
  return files;
}

/** The path of `dir` as the workspace file names it. */
export const workspaceRelative = (root, dir) => relative(root, dir).split("\\").join("/");
