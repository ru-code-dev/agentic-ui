// @vitest-environment node
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, describe, expect, it, vi } from "vite-plus/test";
import { devContract } from "./dev-contract.ts";
import {
  cleanFixtures,
  context,
  fakeServer,
  fixture,
  gate,
  hooks,
  settle,
  KIT,
  V2,
} from "./dev-contract-support.ts";

afterAll(cleanFixtures);

describe("dev server: regenerating atomic's contract files after an edit [LR-02]", () => {
  it("[LR-02] a build in another terminal (the version file changes) reloads the page, too", () => {
    const { atomicDir, playgroundDir, kit, write, versionFile } = fixture();
    const plugin = hooks(devContract({ atomicDir, playgroundDir, regenerate: async () => {} }));
    const fake = fakeServer();
    plugin.configureServer(fake.server);
    fake.watcher.emit("all", "change", versionFile);
    expect(fake.ws.send).not.toHaveBeenCalled();
    plugin.transform.call(context, KIT, kit);
    write(V2);
    fake.watcher.emit("all", "change", versionFile);
    expect(fake.ws.send).toHaveBeenCalledTimes(1);
    fake.watcher.emit("all", "change", versionFile);
    writeFileSync(versionFile, "{ half");
    fake.watcher.emit("all", "change", versionFile);
    writeFileSync(versionFile, JSON.stringify({ contractVersion: 7 }));
    fake.watcher.emit("all", "change", versionFile);
    expect(fake.ws.send).toHaveBeenCalledTimes(1);
  });

  it("[LR-02] a failing regeneration (a syntax error mid-edit) warns and keeps the served version", async () => {
    const { atomicDir, playgroundDir, kit } = fixture();
    const regenerate = vi.fn(async () => {
      throw new Error("SyntaxError: unexpected token");
    });
    const plugin = hooks(devContract({ atomicDir, playgroundDir, debounceMs: 5, regenerate }));
    const fake = fakeServer();
    plugin.configureServer(fake.server);
    plugin.transform.call(context, KIT, kit);
    fake.watcher.emit("all", "change", join(atomicDir, "src", "contract", "catalog.ts"));
    await settle();
    expect(fake.logger.warn).toHaveBeenCalledWith(
      "contract files not regenerated: SyntaxError: unexpected token",
    );
    expect(fake.ws.send).not.toHaveBeenCalled();
  });

  it("[LR-02] an edit during a regeneration runs it again afterwards", async () => {
    const { atomicDir, playgroundDir, kit, write } = fixture();
    const held = gate();
    const regenerate = vi.fn(async () => {
      if (regenerate.mock.calls.length === 1) await held.closed;
      else write(V2);
    });
    const plugin = hooks(devContract({ atomicDir, playgroundDir, debounceMs: 1, regenerate }));
    const fake = fakeServer();
    plugin.configureServer(fake.server);
    plugin.transform.call(context, KIT, kit);
    const edit = () => fake.watcher.emit("all", "change", join(atomicDir, "src", "index.ts"));
    edit();
    await settle(20);
    edit();
    await settle(20);
    expect(regenerate).toHaveBeenCalledTimes(1);
    held.open();
    await settle();
    expect(regenerate).toHaveBeenCalledTimes(2);
    expect(fake.ws.send).toHaveBeenCalledTimes(1);
  });

  it("[LR-02] the default regeneration runs atomic's own scripts/components.mjs, then scripts/catalog.ts, and reports a failure of either", async () => {
    const { atomicDir, playgroundDir, kit } = fixture();
    writeFileSync(
      join(atomicDir, "scripts", "catalog.ts"),
      `import { writeFileSync } from "node:fs";\nwriteFileSync("dist/contract-version.json", JSON.stringify({ contractVersion: ${JSON.stringify(V2)} }));\n`,
    );
    const plugin = hooks(devContract({ atomicDir, playgroundDir, debounceMs: 5 }));
    const fake = fakeServer();
    plugin.configureServer(fake.server);
    plugin.transform.call(context, KIT, kit);
    fake.watcher.emit("all", "change", join(atomicDir, "src", "index.ts"));
    await settle(1500);
    expect(fake.ws.send).toHaveBeenCalledTimes(1);
    writeFileSync(join(atomicDir, "scripts", "catalog.ts"), "throw new Error('schema broke');\n");
    fake.watcher.emit("all", "change", join(atomicDir, "src", "index.ts"));
    await settle(1500);
    expect(fake.logger.warn).toHaveBeenCalledWith(expect.stringContaining("schema broke"));
    writeFileSync(
      join(atomicDir, "scripts", "components.mjs"),
      "throw new Error('src/components/badge: has schema.ts but no component.tsx');\n",
    );
    fake.watcher.emit("all", "change", join(atomicDir, "src", "index.ts"));
    await settle(1500);
    expect(fake.logger.warn).toHaveBeenCalledTimes(2);
    expect(fake.logger.warn).toHaveBeenLastCalledWith(
      expect.stringContaining("src/components/badge: has schema.ts but no component.tsx"),
    );
  }, 20_000);

  it("[LR-02] the pending regeneration is dropped when the server closes", async () => {
    const { atomicDir, playgroundDir } = fixture();
    const regenerate = vi.fn(async () => {});
    const plugin = hooks(devContract({ atomicDir, playgroundDir, debounceMs: 20, regenerate }));
    const fake = fakeServer();
    plugin.configureServer(fake.server);
    fake.watcher.emit("all", "change", join(atomicDir, "src", "index.ts"));
    fake.http.emit("close");
    await settle(60);
    expect(regenerate).not.toHaveBeenCalled();
  });
});
