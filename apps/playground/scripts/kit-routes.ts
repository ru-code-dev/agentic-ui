/**
 * The kits' pages that have their own URL, for the static build's one document per route (static-routes.ts): each kit
 * package's `routes.json` (component demo ids + integration slugs), a data file its build writes. NODE-SAFE: the build
 * reads data and never loads a kit's code, which is for a browser (a kit's modules may touch `window` at import).
 */
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import type { KitRoutes } from "./static-routes.ts";

/** The kit packages the playground shows: one line per kit, in step with `KITS` in src/kits.ts (kit-routes.test.ts). */
export const KIT_PACKAGES: readonly string[] = ["atomic-a2ui-playground"];

/** Each kit package's `routes.json`, resolved by package name from `importer` (the app's vite.config.ts). */
export function readKitRoutes(importer: string): KitRoutes[] {
  const require = createRequire(importer);
  return KIT_PACKAGES.map(
    (name) => JSON.parse(readFileSync(require.resolve(`${name}/routes.json`), "utf8")) as KitRoutes,
  );
}
