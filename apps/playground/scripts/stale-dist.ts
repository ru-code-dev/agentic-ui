/**
 * PG-30 (DEC-010, DEC-099): every workspace package is used through its built `dist` in the production build and
 * the preview (the dev server's one exception is dev-source.ts), the app's own dependencies and theirs. A `dist` older than its `src` silently ships old code (the owner's "validator expects
 * old schema"): the build fails and the preview warns, naming the package and the fix.
 */
import { existsSync, readdirSync, readFileSync, realpathSync, statSync } from "node:fs";
import { join } from "node:path";
import type { Plugin } from "vite-plus";

export interface StaleDist {
  readonly name: string;
  readonly reason: string;
}

/**
 * The files of a `dist` that a dev session rewrites without compiling anything (dev-contract.ts regenerates atomic's
 * contract files after a schema edit): they do not show that the compiled code is as new as the source.
 */
export const GENERATED_DATA = new Set(["catalog.json", "prompt.md", "contract-version.json"]);

/** Newest modification time (ms) of any file under `dir` except the names in `ignore`; 0 when it has none. */
export function newestMtime(dir: string, ignore: ReadonlySet<string> = new Set()): number {
  if (!existsSync(dir)) return 0;
  let newest = 0;
  for (const entry of readdirSync(dir, { withFileTypes: true, recursive: true })) {
    if (!entry.isFile() || ignore.has(entry.name)) continue;
    newest = Math.max(newest, statSync(join(entry.parentPath, entry.name)).mtimeMs);
  }
  return newest;
}

interface Manifest {
  readonly dependencies?: Record<string, string>;
}

/** `workspace:` dependencies of the package in `dir`, and theirs in turn: name → the package's real folder. */
export function workspaceDependencies(
  dir: string,
  found = new Map<string, string>(),
): Map<string, string> {
  const manifest = JSON.parse(readFileSync(join(dir, "package.json"), "utf8")) as Manifest;
  for (const [name, version] of Object.entries(manifest.dependencies ?? {})) {
    if (!version.startsWith("workspace:") || found.has(name)) continue;
    const real = realpathSync(join(dir, "node_modules", name));
    found.set(name, real);
    workspaceDependencies(real, found);
  }
  return found;
}

/** Workspace dependencies (direct and indirect) of the package in `appDir` whose `dist` is missing or older than `src`. */
export function staleWorkspaceDists(appDir: string): StaleDist[] {
  return [...workspaceDependencies(appDir)].flatMap(([name, dir]) => {
    const src = newestMtime(join(dir, "src"));
    const dist = newestMtime(join(dir, "dist"), GENERATED_DATA);
    if (dist === 0) return [{ name, reason: "dist is missing" }];
    if (dist < src)
      return [
        { name, reason: `src changed ${Math.round((src - dist) / 1000)} s after dist was built` },
      ];
    return [];
  });
}

export const staleMessage = (stale: readonly StaleDist[]) =>
  `stale workspace build (PG-30): ${stale.map((s) => `${s.name}: ${s.reason}`).join("; ")}. ` +
  "Run `pnpm build` (or `vp run -r build`) first.";

/** Fails `vp build` and warns on `vp preview` when a workspace dependency's dist is stale. */
export function staleDistCheck(appDir: string): Plugin {
  let building = false;
  return {
    name: "agentic-ui:stale-dist",
    configResolved(config) {
      building = config.command === "build";
    },
    buildStart() {
      const stale = building ? staleWorkspaceDists(appDir) : [];
      if (stale.length > 0) this.error(staleMessage(stale));
    },
    configurePreviewServer(server) {
      const stale = staleWorkspaceDists(appDir);
      if (stale.length > 0) server.config.logger.warn(staleMessage(stale));
    },
  };
}
