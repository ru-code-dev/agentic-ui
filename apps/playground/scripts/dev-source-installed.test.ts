// @vitest-environment node
import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, describe, expect, it } from "vite-plus/test";
import {
  devSourceAliases,
  devSourcePackages,
  installedDir,
  localDedupe,
  localFsAllow,
  localPackages,
} from "./dev-source.ts";

const tmp = fileURLToPath(new URL("../../../WORKFLOW/tmp", import.meta.url));
mkdirSync(tmp, { recursive: true });
const dirs: string[] = [];
afterAll(() => dirs.forEach((dir) => rmSync(dir, { recursive: true, force: true })));

/**
 * A workspace root with an app on the playground package, which depends on atomic-a2ui as `spec`; the installed copy is a
 * folder of its own. With `switched` the root has a hook whose switch names an outside checkout.
 */
function workspace(spec: string, switched = false) {
  const root = mkdtempSync(join(tmp, "dev-source-"));
  dirs.push(root);
  writeFileSync(join(root, "pnpm-workspace.yaml"), "packages: []\n");
  const folder = (dir: string, manifest: object) => {
    mkdirSync(join(dir, "node_modules"), { recursive: true });
    writeFileSync(join(dir, "package.json"), JSON.stringify(manifest));
  };
  const appDir = join(root, "app");
  const playground = join(root, "playground-package");
  const atomic = join(root, "atomic-copy");
  const checkout = join(root, "checkout");
  folder(appDir, { dependencies: { "atomic-a2ui-playground": "workspace:*" } });
  folder(playground, { dependencies: { "atomic-a2ui": spec } });
  folder(atomic, {});
  folder(checkout, { dependencies: { zod: "1" }, peerDependencies: { react: "^18", zod: "1" } });
  symlinkSync(playground, join(appDir, "node_modules", "atomic-a2ui-playground"));
  symlinkSync(atomic, join(playground, "node_modules", "atomic-a2ui"));
  if (switched) {
    const local = { "atomic-a2ui": realpathSync(checkout) };
    writeFileSync(
      join(root, ".pnpmfile.cjs"),
      `module.exports = { localPackages: ${JSON.stringify(local)} };\n`,
    );
  }
  const real = (dir: string) => realpathSync(dir);
  return { appDir, playground: real(playground), atomic: real(atomic), checkout: real(checkout) };
}

const dirsOf = (appDir: string) => devSourcePackages(appDir).map(({ name, dir }) => [name, dir]);

describe("which listed packages the dev server reads as source [LR-01]", () => {
  it("[LR-01] a workspace atomic-a2ui is a source package, its exports alias to its source", () => {
    const { appDir, playground, atomic } = workspace("workspace:*");
    expect(dirsOf(appDir)).toEqual([
      ["atomic-a2ui", atomic],
      ["atomic-a2ui-playground", playground],
    ]);
    expect(devSourceAliases(appDir).map(({ replacement }) => replacement)).toContain(
      join(atomic, "src/index.ts"),
    );
    expect(localPackages(appDir)).toEqual({});
    expect(localDedupe(appDir)).toEqual([]);
    expect(localFsAllow(appDir)).toBeUndefined();
  });

  it("[LR-01] an atomic-a2ui installed from a tarball or a registry has no source: it stays a dist package", () => {
    const { appDir, playground, atomic } = workspace("file:/anywhere/atomic-a2ui-0.1.0.tgz");
    expect(dirsOf(appDir)).toEqual([["atomic-a2ui-playground", playground]]);
    expect(devSourceAliases(appDir).map(({ replacement }) => replacement)).toEqual([
      join(playground, "src/index.ts"),
    ]);
    expect(installedDir(appDir, "atomic-a2ui")).toBe(atomic);
  });

  it("[LR-01] with the local switch of .pnpmfile.cjs on, the outside folder is the source, not the installed hard-link copy", () => {
    const { appDir, playground, atomic, checkout } = workspace("^1.0.0", true);
    expect(localPackages(appDir)).toEqual({ "atomic-a2ui": checkout });
    expect(dirsOf(appDir)).toEqual([
      ["atomic-a2ui", checkout],
      ["atomic-a2ui-playground", playground],
    ]);
    expect(devSourceAliases(appDir).map(({ replacement }) => replacement)).toContain(
      join(checkout, "src/index.ts"),
    );
    expect(installedDir(appDir, "atomic-a2ui")).toBe(checkout);
    expect(installedDir(appDir, "atomic-a2ui")).not.toBe(atomic);
    expect(localDedupe(appDir).toSorted()).toEqual(["react", "zod"]);
    expect(localFsAllow(appDir)).toEqual([dirname(appDir), checkout]);
  });

  it("[LR-01] a package the app has nowhere installed is named", () => {
    expect(() => installedDir(workspace("^1.0.0").appDir, "nothing-here")).toThrow(
      "dev source: nothing-here is not installed for the app",
    );
  });

  it("[LR-01] a folder outside any workspace is refused", () => {
    expect(() => localPackages("/")).toThrow("dev source: no pnpm-workspace.yaml above /");
  });
});
