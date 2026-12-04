/**
 * One copy of each package in a bundle: `duplicatedPackages` reads the source maps of a build and names every package
 * (name and version) that the build took from more than one install folder, as happens when a package taken from a symlinked folder carries
 * its own `node_modules` next to the host's (two Reacts, two Chakras).
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

const INSTALLED = /^(.*\/node_modules\/((?:@[^/]+\/)?[^/]+))\//;

/** `name@version: folder, folder` for each package the maps under `dir` take from several folders; none when each has one. */
export function duplicatedPackages(dir) {
  const folders = new Map();
  for (const entry of readdirSync(dir, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile() || !entry.name.endsWith(".map")) continue;
    const file = join(entry.parentPath, entry.name);
    for (const source of JSON.parse(readFileSync(file, "utf8")).sources) {
      const found = INSTALLED.exec(resolve(dirname(file), source));
      const manifest = found && join(found[1], "package.json");
      if (!manifest || !existsSync(manifest)) continue;
      const key = `${found[2]}@${JSON.parse(readFileSync(manifest, "utf8")).version}`;
      folders.set(key, (folders.get(key) ?? new Set()).add(found[1]));
    }
  }
  return [...folders]
    .filter(([, set]) => set.size > 1)
    .map(([key, set]) => `${key}: ${[...set].toSorted().join(", ")}`)
    .toSorted();
}
