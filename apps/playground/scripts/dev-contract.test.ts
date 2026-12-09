// @vitest-environment node
import { afterAll, describe, expect, it, vi } from "vite-plus/test";
import { join } from "node:path";
import { rmSync } from "node:fs";
import { devContract } from "./dev-contract.ts";
import {
  cleanFixtures,
  context,
  fakeServer,
  fixture,
  hooks,
  settle,
  KIT,
  V1,
  V2,
  type Hooks,
} from "./dev-contract-support.ts";

afterAll(cleanFixtures);

describe("dev server: the page's contract version follows atomic's contract files [LR-02]", () => {
  it("[LR-02] works in the dev server only", () => {
    const { atomicDir, playgroundDir } = fixture();
    const { apply } = hooks(devContract({ atomicDir, playgroundDir }));
    expect(apply({}, { command: "serve", mode: "development" })).toBe(true);
    expect(apply({}, { command: "build", mode: "production" })).toBe(false);
    expect(apply({}, { command: "serve", mode: "test" })).toBe(false);
  });

  it("[LR-02] serves the playground package's CONTRACT_VERSION from atomic's contract-version.json", () => {
    const { atomicDir, playgroundDir, kit } = fixture();
    const { transform } = hooks(devContract({ atomicDir, playgroundDir }));
    expect(transform.call(context, KIT, `${kit}?t=1`)).toBe(
      `export const version = ${JSON.stringify(V1)};\n`,
    );
    expect(transform.call(context, "const x = 1;\n", kit)).toBeNull();
    expect(transform.call(context, KIT, join(atomicDir, "src", "other.ts"))).toBeNull();
  });

  it("[LR-02] names the missing file when atomic was never built", () => {
    const { atomicDir, playgroundDir, kit, versionFile } = fixture();
    rmSync(versionFile);
    const { transform } = hooks(devContract({ atomicDir, playgroundDir }));
    expect(() => transform.call(context, KIT, kit)).toThrow(
      /contract-version\.json is missing: run `pnpm build`/,
    );
  });

  it("[LR-02] a source edit regenerates the files once for a burst and reloads the page with the new version", async () => {
    const { atomicDir, playgroundDir, kit, write } = fixture();
    const regenerate = vi.fn(async () => write(V2));
    const plugin = hooks(devContract({ atomicDir, playgroundDir, debounceMs: 10, regenerate }));
    const fake = fakeServer();
    plugin.configureServer(fake.server);
    plugin.transform.call(context, KIT, kit);
    expect(fake.watcher.add).toHaveBeenCalledWith(
      expect.arrayContaining([
        join(atomicDir, "src"),
        join(atomicDir, "scripts"),
        join(atomicDir, "dist", "contract-version.json"),
      ]),
    );
    for (const event of ["change", "change", "add"])
      fake.watcher.emit("all", event, join(atomicDir, "src", "components", "title", "schema.ts"));
    await settle();
    expect(regenerate).toHaveBeenCalledTimes(1);
    expect(fake.graph.getModulesByFile).toHaveBeenCalledWith(kit);
    expect(fake.graph.invalidateModule).toHaveBeenCalledWith(fake.module);
    expect(fake.ws.send).toHaveBeenCalledExactlyOnceWith({ type: "full-reload" });
    expect(fake.logger.info).toHaveBeenCalledWith(expect.stringContaining(V2), { timestamp: true });
    expect(transform(plugin, kit)).toBe(`export const version = ${JSON.stringify(V2)};\n`);
  });

  it("[LR-02] a contract that did not change (a code edit) regenerates but does not reload", async () => {
    const { atomicDir, playgroundDir, kit } = fixture();
    const regenerate = vi.fn(async () => {});
    const plugin = hooks(devContract({ atomicDir, playgroundDir, debounceMs: 5, regenerate }));
    const fake = fakeServer();
    plugin.configureServer(fake.server);
    plugin.transform.call(context, KIT, kit);
    fake.watcher.emit("all", "change", join(atomicDir, "scripts", "prompt.ts"));
    await settle();
    expect(regenerate).toHaveBeenCalledTimes(1);
    expect(fake.ws.send).not.toHaveBeenCalled();
  });

  it("[LR-02] files outside atomic's src and scripts, and other events, do nothing", async () => {
    const { atomicDir, playgroundDir, kit } = fixture();
    const regenerate = vi.fn(async () => {});
    const plugin = hooks(devContract({ atomicDir, playgroundDir, debounceMs: 5, regenerate }));
    const fake = fakeServer();
    plugin.configureServer(fake.server);
    plugin.transform.call(context, KIT, kit);
    fake.watcher.emit("all", "change", join(playgroundDir, "src", "demos.ts"));
    fake.watcher.emit("all", "change", join(atomicDir, "tests", "x.test.ts"));
    fake.watcher.emit("all", "addDir", join(atomicDir, "src", "new"));
    await settle();
    expect(regenerate).not.toHaveBeenCalled();
  });
});

function transform(plugin: Hooks, file: string) {
  return plugin.transform.call(context, KIT, file);
}
