import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it, vi } from "vite-plus/test";
import { PREPARE, restorePrepare, stripPrepare } from "../../scripts/pack-manifest.mjs";

const own = join(process.cwd(), "package.json");
const original = readFileSync(own, "utf8");
const scratch = mkdtempSync(join(tmpdir(), "atomic-pack-manifest-"));
afterAll(() => rmSync(scratch, { recursive: true, force: true }));

/** A copy of this package's manifest in a scratch package folder of its own. */
function copy(name: string): { folder: string; file: string } {
  const folder = join(scratch, name);
  mkdirSync(folder);
  const file = join(folder, "package.json");
  writeFileSync(file, original);
  return { folder, file };
}

const manifest = (file: string) => JSON.parse(readFileSync(file, "utf8"));

async function runScript(...args: string[]): Promise<void> {
  const argv = process.argv;
  process.argv = [argv[0] ?? "", join(process.cwd(), "scripts", "pack-manifest.mjs"), ...args];
  try {
    vi.resetModules();
    await import("../../scripts/pack-manifest.mjs");
  } finally {
    process.argv = argv;
  }
}

describe("the pack-time manifest (scripts/pack-manifest.mjs, prepack and postpack)", () => {
  it("prepack drops prepare (the generator needs scripts/, which the tarball leaves out) and changes nothing else; postpack puts it back, byte for byte", () => {
    const { file } = copy("round-trip");
    stripPrepare(file);
    const stripped = manifest(file);
    const { scripts, ...rest } = JSON.parse(original);
    const { prepare, ...others } = scripts;
    expect(prepare).toBe(PREPARE);
    expect(stripped).toEqual({ ...rest, scripts: others });
    expect(readFileSync(file, "utf8")).toBe(`${JSON.stringify(stripped, null, 2)}\n`);
    restorePrepare(file);
    expect(readFileSync(file, "utf8")).toBe(original);
    restorePrepare(file);
    expect(readFileSync(file, "utf8")).toBe(original);
  });

  it("run as a script (prepack, postpack) it edits the manifest of the package folder it is given, never this tree", async () => {
    const { folder, file } = copy("script");
    await runScript("prepack", folder);
    expect(manifest(file).scripts).not.toHaveProperty("prepare");
    expect(readFileSync(own, "utf8")).toBe(original);
    await runScript("postpack", folder);
    expect(readFileSync(file, "utf8")).toBe(original);
  });

  it("refuses any other phase, also an inherited key, and names the two it knows", async () => {
    const { folder, file } = copy("refused");
    await expect(runScript("toString", folder)).rejects.toThrow(
      'pack-manifest: "toString" is no phase; expected prepack or postpack',
    );
    await expect(runScript()).rejects.toThrow('pack-manifest: "" is no phase');
    expect(readFileSync(file, "utf8")).toBe(original);
  });
});
