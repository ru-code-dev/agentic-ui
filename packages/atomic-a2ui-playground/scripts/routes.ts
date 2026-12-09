import { mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { INTEGRATIONS } from "../src/integrations/meta.ts";

export interface Routes {
  readonly componentDemos: readonly { readonly id: string }[];
  readonly compositionDemos: readonly { readonly id: string }[];
  readonly integrations: readonly { readonly slug: string }[];
}

/** The demo ids of `kind`, in id order (the ids, never the file names: `text` before `text-field`, as the registry). */
const demoIds = (root: string, kind: string): { readonly id: string }[] =>
  readdirSync(join(root, "src", "demos", kind))
    .filter((name) => name.endsWith(".json"))
    .map((name) => ({ id: name.replace(/\.json$/, "") }))
    .toSorted((a, b) => a.id.localeCompare(b.id));

export function routesOf(root: string): Routes {
  return {
    componentDemos: demoIds(root, "components"),
    compositionDemos: demoIds(root, "compositions"),
    integrations: INTEGRATIONS.map(({ slug }) => ({ slug })),
  };
}

export function writeRoutes(root: string): void {
  mkdirSync(join(root, "dist"), { recursive: true });
  writeFileSync(join(root, "dist", "routes.json"), `${JSON.stringify(routesOf(root), null, 2)}\n`);
}
