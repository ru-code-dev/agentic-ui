/**
 * `vp dev` keeps atomic's generated contract files (dist/catalog.json, prompt.md, contract-version.json: what the
 * agent server is synced from and what the page names as its contract version) in step with the source it serves:
 *  - an edit under atomic's `src/` or `scripts/` runs atomic's own registry generator (`scripts/components.mjs`: a new
 *    component folder appears) and its `scripts/catalog.ts` again (debounced);
 *  - the page's contract version (`import.meta.env.CONTRACT_VERSION`, a build-time constant of the playground package)
 *    is read from dist/contract-version.json while serving, and a change of that file (by this regeneration or by a
 *    build in another terminal) re-serves the modules that carry it and reloads the page (which then clears its
 *    saved chats of the old contract, src/chats/outdated-chats.ts).
 * Dev server only (`isDevServer`): the build embeds the version with its own define.
 */
import { execFile } from "node:child_process";
import { readFileSync } from "node:fs";
import { join, sep } from "node:path";
import type { Plugin, ViteDevServer } from "vite-plus";
import { isDevServer } from "./dev-source.ts";

const VERSION = "import.meta.env.CONTRACT_VERSION";
const WATCHED = new Set(["add", "change", "unlink"]);

export interface DevContractOptions {
  /** The folder of atomic-a2ui. */
  readonly atomicDir: string;
  /** The folder of the package whose source reads `import.meta.env.CONTRACT_VERSION`. */
  readonly playgroundDir: string;
  readonly debounceMs?: number;
  /** Writes atomic's generated files again; the default runs its `scripts/components.mjs`, then its `scripts/catalog.ts`. */
  readonly regenerate?: () => Promise<void>;
}

const run = (atomicDir: string, args: readonly string[]) =>
  new Promise<void>((resolve, reject) => {
    execFile(
      process.execPath,
      [...args],
      { cwd: atomicDir, encoding: "utf8" },
      (error, _stdout, stderr) =>
        error ? reject(new Error(stderr.trim() || error.message)) : resolve(),
    );
  });

/**
 * The registry generator (`scripts/components.mjs`, plain node) then `scripts/catalog.ts` of the package in
 * `atomicDir`, the latter run by the package's own `unrun` (as its build does; node 22 runs no `.ts`).
 */
const runCatalog = (atomicDir: string) => async () => {
  await run(atomicDir, ["scripts/components.mjs"]);
  await run(atomicDir, [
    join(atomicDir, "node_modules", "unrun", "dist", "cli.mjs"),
    "scripts/catalog.ts",
  ]);
};

const inside = (dir: string, file: string) => file.startsWith(dir + sep);

export function devContract(options: DevContractOptions): Plugin {
  const { atomicDir, playgroundDir, debounceMs = 100 } = options;
  const regenerate = options.regenerate ?? runCatalog(atomicDir);
  const versionFile = join(atomicDir, "dist", "contract-version.json");
  const sources = [join(atomicDir, "src"), join(atomicDir, "scripts")];
  const carriers = new Set<string>();
  let served: string | undefined;

  /** The version on disk; undefined while the file is missing or half written. */
  const readVersion = (): string | undefined => {
    try {
      const { contractVersion } = JSON.parse(readFileSync(versionFile, "utf8")) as {
        contractVersion?: unknown;
      };
      return typeof contractVersion === "string" ? contractVersion : undefined;
    } catch {
      return undefined;
    }
  };

  const reload = (server: ViteDevServer, version: string) => {
    const graph = server.environments.client.moduleGraph;
    for (const file of carriers)
      for (const module of graph.getModulesByFile(file) ?? []) graph.invalidateModule(module);
    server.config.logger.info(`contract version ${version}: reloading the page`, {
      timestamp: true,
    });
    server.ws.send({ type: "full-reload" });
  };

  return {
    name: "agentic-ui:dev-contract",
    enforce: "pre",
    apply: (_, env) => isDevServer(env),
    transform(code, id) {
      const file = id.split("?")[0] ?? id;
      if (!inside(playgroundDir, file) || !code.includes(VERSION)) return null;
      const version = readVersion();
      if (version === undefined) this.error(`${versionFile} is missing: run \`pnpm build\` once`);
      carriers.add(file);
      served = version;
      return code.replaceAll(VERSION, JSON.stringify(version));
    },
    configureServer(server) {
      server.watcher.add([...sources, versionFile]);
      const check = () => {
        const version = readVersion();
        if (served === undefined || version === undefined || version === served) return;
        served = version;
        reload(server, version);
      };
      let timer: NodeJS.Timeout | undefined;
      let running = false;
      let again = false;
      const run = async (): Promise<void> => {
        if (running) {
          again = true;
          return;
        }
        running = true;
        try {
          await regenerate();
        } catch (error) {
          server.config.logger.warn(`contract files not regenerated: ${(error as Error).message}`);
        }
        running = false;
        if (again) {
          again = false;
          await run();
        } else check();
      };
      server.watcher.on("all", (event, file) => {
        if (!WATCHED.has(event)) return;
        if (file === versionFile) return check();
        if (!sources.some((dir) => inside(dir, file))) return;
        clearTimeout(timer);
        timer = setTimeout(() => void run(), debounceMs);
      });
      server.httpServer?.once("close", () => clearTimeout(timer));
    },
  };
}
