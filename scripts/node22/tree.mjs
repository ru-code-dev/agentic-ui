/** What the Node proof (proof.mjs) does to the tree and to the env; free of the Node 22 env, so the unit tests can load it. */
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync } from "node:fs";
import { delimiter, dirname, isAbsolute, join, sep } from "node:path";

/** Output files of the Python-made part of `pnpm build` (and of `pnpm run handover`, which needs the Python too): none may exist after a build without a Python 3.13. */
export const PYTHON_OUTPUTS = [
  "apps/agent-server/dist/agentic-ui-server.pyz",
  "apps/agent-server/fallback.json",
  "apps/agent-server/SERVER-CONTRACT.md",
  "apps/agent-server/validator-cases/cases.json",
  "handover/manifest.json",
];

/** What a package manager puts on the PATH of its scripts: a package's `.bin` and pnpm's `node-gyp-bin`. */
const injectedByPnpm = (dir) =>
  /(^|[\\/])node_modules([\\/]|$)/.test(dir) || /[\\/]node-gyp-bin$/.test(dir);

/**
 * The env of an owner-flow proof: what the owner and CI have, not what the agents' `scripts/workflow-env.sh` adds. Only
 * `HOME` (a scratch folder, so no tool writes outside the repo), a PATH of the system's directories with the
 * Node 22.16 first (left out: every directory under `workflowDir`, the agents' Python, ruff and uv among them; every relative
 * entry; the `node_modules/.bin` and `node-gyp-bin` folders pnpm adds, so no monorepo binary is reachable), the
 * pnpm's own two folders (`XDG_DATA_HOME`: its store and the pnpm version it switches to; `XDG_CACHE_HOME`: its registry
 * metadata, which the offline install needs), CI mode, no colour, and `CHOKIDAR_USEPOLLING` only when the caller set it. No `TMPDIR` (the system's), no other `XDG_*`,
 * `UV_*`, `npm_config_*`, `VP_HOME`, `AGENTIC_UI_*`.
 */
export function cleanEnv({ base, home, nodeBin, workflowDir }) {
  const system = base.PATH.split(delimiter).filter(
    (dir) =>
      isAbsolute(dir) &&
      !injectedByPnpm(dir) &&
      dir !== workflowDir &&
      !dir.startsWith(`${workflowDir}${sep}`),
  );
  const env = { HOME: home, PATH: [nodeBin, ...system].join(delimiter), CI: "true", NO_COLOR: "1" };
  // CHOKIDAR_USEPOLLING: a caller who set it on purpose (file watchers exhausted on their machine) keeps it.
  for (const name of ["XDG_DATA_HOME", "XDG_CACHE_HOME", "CHOKIDAR_USEPOLLING"])
    if (base[name] !== undefined) env[name] = base[name];
  return env;
}

/** Copies the tracked and the new (not ignored) files of the git working tree at `root` into `target`; the files copied. */
export function copyTree(root, target) {
  const listed = execFileSync(
    "git",
    ["ls-files", "-z", "--cached", "--others", "--exclude-standard"],
    {
      cwd: root,
      encoding: "utf8",
      maxBuffer: 1 << 26,
    },
  );
  const files = listed.split("\0").filter((name) => name && existsSync(join(root, name)));
  for (const file of files) {
    mkdirSync(dirname(join(target, file)), { recursive: true });
    cpSync(join(root, file), join(target, file));
  }
  return files;
}

/** What `pnpm build` writes on any machine (JavaScript only): present after the proof's build. */
export const BUILT = [
  "packages/atomic-a2ui/dist/index.mjs",
  "packages/atomic-a2ui/dist/catalog.json",
  "packages/atomic-a2ui-playground/dist/index.mjs",
  "apps/agent-server/src/agentic_ui_server/data/catalog.json",
  "apps/playground/dist/index.html",
];

/** The lines of `output` that are a warning or an "experimental" notice (the proof wants none from install, build, lint, typecheck, fmt:check). */
export const warningLines = (output) =>
  output.split("\n").filter((line) => /\bwarn(ing)?\b|\bexperimental\b/i.test(line));
