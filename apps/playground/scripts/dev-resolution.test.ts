// @vitest-environment node
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vite-plus/test";
import { createServer, resolveConfig } from "vite";
import { devSourcePackages, isDevServer, localPackages, packageDir } from "./dev-source.ts";

const appDir = fileURLToPath(new URL("..", import.meta.url));
const configFile = join(appDir, "vite.config.ts");
const importer = join(packageDir(appDir, "atomic-a2ui-playground"), "src", "kit.ts");

const exportKeys = (dir: string): string[] => {
  const manifest = JSON.parse(readFileSync(join(dir, "package.json"), "utf8"));
  return Object.entries<unknown>(manifest.exports)
    .filter(([, target]) => typeof target === "object")
    .map(([key]) => key);
};

const specifier = (name: string, key: string) => (key === "." ? name : `${name}/${key.slice(2)}`);
const specifiersOf = (packages: ReadonlyArray<{ name: string; entries: object }>) =>
  packages.flatMap(({ name, entries }) => Object.keys(entries).map((key) => specifier(name, key)));
const sourced = devSourcePackages(appDir);
/** The source packages the app installs as workspace packages (not the local switch's, which `file:` installs as a copy). */
const workspaced = sourced.filter(({ name }) => !(name in localPackages(appDir)));

async function resolver(mode: "development" | "production") {
  const server = await createServer({
    configFile,
    mode,
    logLevel: "silent",
    appType: "custom",
    server: { middlewareMode: true, hmr: false, ws: false },
  });
  const resolve = async (id: string) =>
    (await server.environments.client.pluginContainer.resolveId(id, importer))?.id ?? "";
  return { resolve, close: () => server.close() };
}

async function configOf(command: "build" | "serve", mode: string, isPreview = false) {
  return resolveConfig({ configFile, logLevel: "silent" }, command, mode, mode, isPreview);
}

const sourceAliases = (config: Awaited<ReturnType<typeof configOf>>) =>
  config.resolve.alias.filter((entry) => String(entry.find).includes("atomic-a2ui"));

describe("the dev server reads the packages' source, everything else their dist [PG-30, LR-01]", () => {
  it("[LR-01] vp dev resolves every export of the listed packages to a source file", async () => {
    const { resolve, close } = await resolver("development");
    try {
      for (const name of specifiersOf(sourced)) {
        const file = await resolve(name);
        expect(file, name).toMatch(/\/atomic-a2ui(?:-playground)?\/(?:src|scripts)\/.+\.tsx?$/);
        expect(existsSync(file), file).toBe(true);
      }
    } finally {
      await close();
    }
  }, 30_000);

  it("[LR-01] the data files and the type package stay dist files in vp dev", async () => {
    const { resolve, close } = await resolver("development");
    try {
      expect(await resolve("atomic-a2ui/contract-version.json")).toMatch(
        /atomic-a2ui\/dist\/contract-version\.json$/,
      );
      expect(await resolve("atomic-a2ui/catalog.json")).toMatch(
        /atomic-a2ui\/dist\/catalog\.json$/,
      );
    } finally {
      await close();
    }
  }, 30_000);

  it("[PG-30, LR-01] a production build resolves the same names to dist", async () => {
    const { resolve, close } = await resolver("production");
    try {
      for (const name of specifiersOf(workspaced))
        expect(await resolve(name), name).toMatch(/\/dist\/[^/]+\.m?js$/);
    } finally {
      await close();
    }
  }, 30_000);

  it("[LR-01] the app's unit tests (mode test), a build and vp preview have no source alias; vp dev has them", async () => {
    expect(sourceAliases(await configOf("serve", "development"))).toHaveLength(
      specifiersOf(sourced).length,
    );
    expect(sourceAliases(await configOf("serve", "test"))).toEqual([]);
    expect(sourceAliases(await configOf("build", "production"))).toEqual([]);
    expect(sourceAliases(await configOf("serve", "development", true))).toEqual([]);
  }, 30_000);

  it("[LR-01] the dev server is exactly: serve + development, not preview", () => {
    expect(isDevServer({ command: "serve", mode: "development" })).toBe(true);
    expect(isDevServer({ command: "serve", mode: "development", isPreview: true })).toBe(false);
    expect(isDevServer({ command: "serve", mode: "test" })).toBe(false);
    expect(isDevServer({ command: "build", mode: "production" })).toBe(false);
  });

  it("[LR-01] every JavaScript export of a listed package has a dev source entry that exists", () => {
    for (const { name, entries, dir } of sourced) {
      expect(Object.keys(entries).toSorted(), name).toEqual(exportKeys(dir).toSorted());
      for (const file of Object.values(entries))
        expect(existsSync(join(dir, file)), `${name}: ${file}`).toBe(true);
    }
  });
});
