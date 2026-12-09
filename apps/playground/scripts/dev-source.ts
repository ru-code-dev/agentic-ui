/**
 * The dev server's one exception to "workspace packages are used through their dist" (PG-30, DEC-099): `vp dev` reads the
 * source of the packages in `DEV_SOURCE`, so an edit shows in the open page at once (Vite's hot reload), with no
 * rebuild in between. Only the dev server does: the production build, `vp preview`, the unit tests (mode `test`) and
 * the packages' `exports` stay dist-only. Packages are found through the app's own `workspace:` dependencies, or, for a
 * package developed outside the repo, through the local switch of `.pnpmfile.cjs` (`localPackages`: the outside folder
 * itself, which `pnpm install` holds as `file:` hard links); never by a relative path (the boundary gate). Every package.json
 * export of a listed package must have an entry here (dev-resolution.test.ts).
 */
import { existsSync, readFileSync, realpathSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { searchForWorkspaceRoot } from "vite";
import type { ConfigEnv, Plugin } from "vite-plus";
import { workspaceDependencies } from "./stale-dist.ts";

/** package name → export key of its package.json → the source file the dev server reads instead of the dist. */
export const DEV_SOURCE: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  "atomic-a2ui": {
    ".": "src/index.ts",
    "./validate": "src/validate.ts",
    "./tooling": "scripts/tooling.ts",
    "./raw-text": "scripts/raw-text.ts",
  },
  "atomic-a2ui-playground": { ".": "src/index.ts" },
};

export interface SourceAlias {
  readonly find: RegExp;
  readonly replacement: string;
}

/** True only for `vp dev` (not build, not preview, not the unit tests). */
export const isDevServer = (env: Pick<ConfigEnv, "command" | "mode" | "isPreview">) =>
  env.command === "serve" && env.mode === "development" && env.isPreview !== true;

const escape = (text: string) => text.replaceAll(/[.*+?^${}()|[\]\\/]/g, "\\$&");

/** The folder of the workspace package `name`, which the app uses directly or through another workspace package. */
export function packageDir(appDir: string, name: string): string {
  const dir = workspaceDependencies(appDir).get(name);
  if (dir === undefined)
    throw new Error(`dev source: ${name} is not a workspace dependency of the app`);
  return dir;
}

/** The nearest folder up from `dir` that holds a `pnpm-workspace.yaml`. */
function workspaceRoot(dir: string): string {
  for (let at = dir; ; at = dirname(at)) {
    if (existsSync(join(at, "pnpm-workspace.yaml"))) return at;
    if (dirname(at) === at) throw new Error(`dev source: no pnpm-workspace.yaml above ${dir}`);
  }
}

/** Package name → outside folder, from the local switch of the workspace's `.pnpmfile.cjs` (empty while it is off). */
export function localPackages(appDir: string): Record<string, string> {
  const pnpmfile = join(workspaceRoot(appDir), ".pnpmfile.cjs");
  if (!existsSync(pnpmfile)) return {};
  return createRequire(pnpmfile)(pnpmfile).localPackages as Record<string, string>;
}

/**
 * The listed packages that are source folders for the app: `workspace:` dependencies and the local switch's folders.
 * One installed from a registry or a `file:` tarball (a consumer of an extracted atomic) has no source to read: it
 * stays a dist package.
 */
export function devSourcePackages(appDir: string) {
  const found = new Map([
    ...workspaceDependencies(appDir),
    ...Object.entries(localPackages(appDir)),
  ]);
  return Object.entries(DEV_SOURCE).flatMap(([name, entries]) => {
    const dir = found.get(name);
    return dir === undefined ? [] : [{ name, entries, dir }];
  });
}

/** The folder `name` is installed in for the app or one of its workspace dependencies, or the local switch's folder. */
export function installedDir(appDir: string, name: string): string {
  const local = localPackages(appDir)[name];
  if (local !== undefined) return local;
  for (const dir of [appDir, ...workspaceDependencies(appDir).values()]) {
    const link = join(dir, "node_modules", name);
    if (existsSync(link)) return realpathSync(link);
  }
  throw new Error(`dev source: ${name} is not installed for the app`);
}

/**
 * The dependencies and peers of the local switch's packages. Their source is served from the outside folder, whose own
 * `node_modules` would give a second React or `@a2ui/*` next to the app's; the dev server takes each
 * of them from the app.
 */
export function localDedupe(appDir: string): string[] {
  const names = Object.values(localPackages(appDir)).flatMap((dir) => {
    const manifest = JSON.parse(readFileSync(join(dir, "package.json"), "utf8"));
    return Object.keys({ ...manifest.dependencies, ...manifest.peerDependencies });
  });
  return [...new Set(names)];
}

/** The alias of each listed export of a source package, the longest specifier first (`atomic-a2ui/tooling` before `atomic-a2ui`). */
export function devSourceAliases(appDir: string): SourceAlias[] {
  return devSourcePackages(appDir)
    .flatMap(({ name, entries, dir }) =>
      Object.entries(entries).map(([key, file]) => {
        const specifier = key === "." ? name : `${name}/${key.slice(2)}`;
        return {
          find: new RegExp(`^${escape(specifier)}$`),
          replacement: join(dir, file),
          specifier,
        };
      }),
    )
    .toSorted((a, b) => b.specifier.length - a.specifier.length)
    .map(({ find, replacement }) => ({ find, replacement }));
}

/**
 * The folders the dev server may serve when the local switch is on: Vite's default (the workspace) plus the outside
 * folders. Without them the outside source is served only while it is in the module graph: a request in the instant
 * after an edit (the page reload of the edit) got an unprocessed `.tsx` and the old page reported
 * `SyntaxError: Unexpected identifier 'HeadingProps'` (about one run in ten of the refresh test, none in forty with this).
 */
export function localFsAllow(appDir: string): string[] | undefined {
  const local = Object.values(localPackages(appDir));
  return local.length === 0 ? undefined : [searchForWorkspaceRoot(appDir), ...local];
}

/** Resolves the listed packages to their source in `vp dev` only. */
export function devSource(appDir: string): Plugin {
  return {
    name: "agentic-ui:dev-source",
    config(_, env) {
      if (!isDevServer(env)) return {};
      const allow = localFsAllow(appDir);
      return {
        resolve: { alias: devSourceAliases(appDir), dedupe: localDedupe(appDir) },
        ...(allow === undefined ? {} : { server: { fs: { allow } } }),
      };
    },
  };
}
