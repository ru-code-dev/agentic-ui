import { EventEmitter } from "node:events";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { vi } from "vite-plus/test";
import type { Plugin } from "vite-plus";

/** Fixtures of the dev-contract tests: atomic and the playground package in a temp folder, a fake dev server. */
const tmp = fileURLToPath(new URL("../../../WORKFLOW/tmp", import.meta.url));
mkdirSync(tmp, { recursive: true });
const dirs: string[] = [];
export const cleanFixtures = () =>
  dirs.forEach((dir) => rmSync(dir, { recursive: true, force: true }));

export const V1 = "urn:atomic-a2ui:v1 sha256:aaaaaaaaaaaa";
export const V2 = "urn:atomic-a2ui:v1 sha256:bbbbbbbbbbbb";
export const KIT = "export const version = import.meta.env.CONTRACT_VERSION;\n";

/** atomic (`dist/contract-version.json` = V1) and the playground package, in a temp folder. */
export function fixture() {
  const root = mkdtempSync(join(tmp, "dev-contract-"));
  dirs.push(root);
  const atomicDir = join(root, "atomic");
  const playgroundDir = join(root, "playground");
  mkdirSync(join(atomicDir, "dist"), { recursive: true });
  mkdirSync(join(atomicDir, "src"));
  mkdirSync(join(atomicDir, "scripts"));
  writeFileSync(
    join(atomicDir, "scripts", "components.mjs"),
    'console.log("components: Fixture");\n',
  );
  mkdirSync(join(atomicDir, "node_modules"));
  const appDir = fileURLToPath(new URL("..", import.meta.url));
  symlinkSync(join(appDir, "node_modules", "unrun"), join(atomicDir, "node_modules", "unrun"));
  mkdirSync(join(playgroundDir, "src"), { recursive: true });
  const versionFile = join(atomicDir, "dist", "contract-version.json");
  const write = (version: string) =>
    writeFileSync(versionFile, JSON.stringify({ contractVersion: version }));
  write(V1);
  return {
    atomicDir,
    playgroundDir,
    versionFile,
    write,
    kit: join(playgroundDir, "src", "kit.ts"),
  };
}

/** The plugin's hooks as plain functions; `this.error` throws. */
export interface Hooks {
  apply: (config: object, env: object) => boolean;
  transform: (this: { error(message: string): never }, code: string, id: string) => string | null;
  configureServer: (server: unknown) => void;
}
export const hooks = (plugin: Plugin) => plugin as unknown as Hooks;
export const context = {
  error: (message: string): never => {
    throw new Error(message);
  },
};

export function fakeServer() {
  const watcher = Object.assign(new EventEmitter(), { add: vi.fn() });
  const module = { id: "kit" };
  const graph = { getModulesByFile: vi.fn(() => new Set([module])), invalidateModule: vi.fn() };
  const logger = { info: vi.fn(), warn: vi.fn() };
  const ws = { send: vi.fn() };
  const http = new EventEmitter();
  return {
    watcher,
    graph,
    logger,
    ws,
    http,
    module,
    server: {
      watcher,
      environments: { client: { moduleGraph: graph } },
      config: { logger },
      ws,
      httpServer: http,
    },
  };
}

export const settle = (ms = 60) => new Promise((resolve) => setTimeout(resolve, ms));

/** A promise and the function that resolves it. */
export function gate() {
  const handle = { open: (): void => undefined };
  const closed = new Promise<void>((resolve) => (handle.open = resolve));
  return { closed, open: handle.open };
}
