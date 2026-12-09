/**
 * SV-C23 / DEC-037: writes the hand-over bundle (bundle.mjs) into handover/ (root `pnpm run handover`, last step
 * of `pnpm build`; handover/ is a gitignored build output). Files of handover/ that are not part of the bundle are
 * removed.
 * Usage: node scripts/handover/write.mjs [--root <dir>]   (--root: a copy of the repo, for tests)
 */
import { existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { argv } from "node:process";
import { fileURLToPath } from "node:url";
import { BUNDLE_DIR, MANIFEST, buildBundle } from "./bundle.mjs";

const rootAt = argv.indexOf("--root");
const root = resolve(rootAt >= 0 ? argv[rootAt + 1] : fileURLToPath(new URL("../..", import.meta.url)));
const dir = join(root, BUNDLE_DIR);

/** Every file under handover/ on disk (bundle-relative). */
function filesOnDisk(at = dir) {
  if (!existsSync(at)) return [];
  return readdirSync(at, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory()
      ? filesOnDisk(join(at, entry.name))
      : [relative(dir, join(at, entry.name)).replaceAll("\\", "/")],
  );
}

const bundle = buildBundle(root);
for (const path of filesOnDisk().filter((path) => !(path in bundle))) rmSync(join(dir, path));
for (const [path, text] of Object.entries(bundle)) {
  mkdirSync(dirname(join(dir, path)), { recursive: true });
  writeFileSync(join(dir, path), text);
}
const { contentHash } = JSON.parse(bundle[MANIFEST]);
console.log(`handover: ${Object.keys(bundle).length} files (${contentHash.slice(0, 19)})`);
