/**
 * The standalone proof (`pnpm check:standalone`, the last step of `pnpm check`): atomic-a2ui works as a project of its
 * own and the monorepo uses it only as a dependency, in the two ways an extracted atomic is consumed. Every command
 * runs on the project-local Node 22.16 (scripts/node22/run.mjs). Everything runs
 * on a copy of the package in a temporary folder outside the repo (`/tmp`, deleted at the end, also after a failure);
 * the pnpm store and caches stay project-local (scripts/workflow-env.sh). The copy keeps its own `node_modules`.
 *  1. alone, in a clean env (the system's TMPDIR, a scratch HOME, no workflow-env.sh redirects; `ownerEnv`): `pnpm install --frozen-lockfile` (its own pnpm-lock.yaml and pnpm-workspace.yaml: a lockfile whose
 *     settings pnpm did not read fails the frozen install; no warning line) giving the React of the peer range's floor
 *     (its devDependencies; the workspace overrides them to the playground's React), `pnpm build`, `pnpm test` (100%
 *     coverage, on that React), `typecheck`, `lint`, `fmt:check`;
 *  2. packed: `pnpm pack` of that build, the monorepo (React 18.3) depending on the tarball (`file:`, like a registry
 *     install), and a host on each end of the peer range (hosts.mjs: React 18.2.0 by npm and by pnpm, React 19 by
 *     pnpm) installing it with no peer warning, building and rendering a surface in a browser;
 *  3. local: the way it is developed: the local switch of `.pnpmfile.cjs` (a gitignored symlink) points at the copy and
 *     `pnpm install` takes atomic from it as `file:` (dependencies installed in the monorepo's context, one React
 *     tree, like a registry install; `link:` would keep the copy's own node_modules), with `pnpm dev` and a hot
 *     reload of an edit in the copy's source.
 * Phases 2 and 3 (consume.mjs) re-run what reads atomic: the packages' and the playground's tests and builds, one copy
 * of every package in the bundle, the server's data sync and the agreement suites; not the whole
 * server suite, which `pnpm check` ran before. `--update-lock` regenerates the package's pnpm-lock.yaml (a plain
 * install; the file is copied back); `--alone` stops after step 1.
 */
import {
  cpSync,
  existsSync,
  lstatSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
} from "node:fs";
import { join } from "node:path";
import { atomicDir } from "../atomic-dir.mjs";
import { consume, putBack, switchPath } from "./consume.mjs";
import { peerFloor } from "./host.mjs";
import { proveHosts } from "./hosts.mjs";
import { warningLines } from "../node22/tree.mjs";
import { ownerRunner, pnpm, root } from "./run.mjs";

const args = new Set(process.argv.slice(2));
const NOT_COPIED = new Set(["node_modules", "dist", "coverage"]);

function alone(copy, home) {
  const { pnpm: ownerPnpm } = ownerRunner(home);
  const lock = join(atomicDir(root), "pnpm-lock.yaml");
  const update = args.has("--update-lock") || !existsSync(lock);
  const version = ownerPnpm("alone: node -v", copy, "exec", "node", "-v").trim();
  if (version !== "v22.16.0") throw new Error(`the proof's node is ${version}, not v22.16.0`);
  const install = update ? ["install", "--no-frozen-lockfile"] : ["install", "--frozen-lockfile"];
  const installed = ownerPnpm(
    "alone: pnpm install",
    copy,
    ...install,
    "--config.confirmModulesPurge=false",
  );
  // A resolving install (`--update-lock`) also lists deprecated transitive packages; the frozen install the proof
  // gates never does, and the notice says nothing about the lockfile.
  const warnings = warningLines(installed).filter(
    (line) => !(update && /deprecated subdependencies/.test(line)),
  );
  if (warnings.length > 0)
    throw new Error(`alone: pnpm install printed warnings:\n${warnings.join("\n")}`);
  if (update) cpSync(join(copy, "pnpm-lock.yaml"), lock);
  const floor = peerFloor(
    JSON.parse(readFileSync(join(copy, "package.json"), "utf8")).peerDependencies.react,
  );
  for (const name of ["react", "react-dom"]) {
    const installed = ownerPnpm(
      `alone: ${name} is the peer floor`,
      copy,
      "exec",
      "node",
      "-p",
      `require("${name}/package.json").version`,
    ).trim();
    if (installed !== floor)
      throw new Error(
        `alone: the copy's ${name} is ${installed}, not the peer range's floor ${floor}`,
      );
  }
  for (const script of ["build", "test", "typecheck", "lint", "fmt:check"])
    ownerPnpm(`alone: pnpm ${script}`, copy, "run", script);
}

/** The tarball `pnpm pack` writes into `scratch` for the package in `copy`. */
function pack(copy, scratch) {
  pnpm("pack: pnpm pack", copy, "pack", "--pack-destination", scratch);
  const tarball = readdirSync(scratch).find((name) => name.endsWith(".tgz"));
  if (tarball === undefined) throw new Error("pack: pnpm pack wrote no tarball");
  return join(scratch, tarball);
}

async function main() {
  if (putBack()) console.log("standalone: put back the files an earlier run left edited");
  if (lstatSync(switchPath, { throwIfNoEntry: false }))
    throw new Error(`the local switch ${switchPath} is on: remove it, the proof runs with it off`);
  const scratch = mkdtempSync("/tmp/atomic-standalone-");
  const stop = () => {
    putBack();
    rmSync(scratch, { recursive: true, force: true });
    process.exit(130);
  };
  process.once("SIGINT", stop);
  process.once("SIGTERM", stop);
  try {
    const copy = join(scratch, "atomic-a2ui");
    cpSync(atomicDir(root), copy, {
      recursive: true,
      filter: (source) => !NOT_COPIED.has(source.split("/").at(-1)),
    });
    alone(copy, join(scratch, "home"));
    if (args.has("--alone")) return;
    const tarball = pack(copy, scratch);
    consume({ label: "packed", spec: `file:${tarball}`, scratch });
    await proveHosts({ tarball, scratch });
    consume({ label: "local", local: copy, scratch, dev: true });
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}

const started = Date.now();
try {
  await main();
  console.log(`standalone proof ok (${Math.round((Date.now() - started) / 1000)} s)`);
} catch (error) {
  console.error(`standalone proof FAILED: ${error.message}`);
  process.exitCode = 1;
}
