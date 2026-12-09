import { readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const PREPARE = "node scripts/components.mjs";

const read = (file) => JSON.parse(readFileSync(file, "utf8"));
const write = (file, manifest) => writeFileSync(file, `${JSON.stringify(manifest, null, 2)}\n`);

export function stripPrepare(file) {
  const manifest = read(file);
  const scripts = { ...manifest.scripts };
  delete scripts.prepare;
  write(file, { ...manifest, scripts });
}

export function restorePrepare(file) {
  const manifest = read(file);
  write(file, { ...manifest, scripts: { prepare: PREPARE, ...manifest.scripts } });
}

export const PHASES = { prepack: stripPrepare, postpack: restorePrepare };

const self = fileURLToPath(import.meta.url);

if (process.argv[1] !== undefined && resolve(process.argv[1]) === self) {
  const [phase = "", ...folder] = process.argv.slice(2);
  if (!Object.hasOwn(PHASES, phase))
    throw new Error(
      `pack-manifest: "${phase}" is no phase; expected ${Object.keys(PHASES).join(" or ")}`,
    );
  PHASES[phase](resolve(dirname(self), "..", ...folder, "package.json"));
}
