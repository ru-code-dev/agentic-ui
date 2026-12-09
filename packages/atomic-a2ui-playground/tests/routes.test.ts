import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vite-plus/test";
import { routesOf, writeRoutes } from "../scripts/routes.ts";
import { INTEGRATIONS } from "../src/integrations/meta.ts";
import { atomicKit } from "../src/kit.ts";

const root = process.cwd();
const copy = mkdtempSync(join(tmpdir(), "routes-"));
afterAll(() => rmSync(copy, { recursive: true, force: true }));

describe("routes.json (the build's data file: the kit's pages that have their own URL)", () => {
  it("[NODE-SAFE, ATOMIC-R17] names every component demo id, composition id and integration slug of the kit, in the kit's order", () => {
    const routes = routesOf(root);
    expect(routes.componentDemos).toEqual(atomicKit.componentDemos.map(({ id }) => ({ id })));
    expect(routes.compositionDemos).toEqual(atomicKit.compositionDemos.map(({ id }) => ({ id })));
    expect(routes.compositionDemos.length).toBeGreaterThan(0);
    expect(routes.integrations).toEqual(atomicKit.integrations.map(({ slug }) => ({ slug })));
    expect(atomicKit.integrations.map(({ slug }) => slug)).toEqual(
      INTEGRATIONS.map(({ slug }) => slug),
    );
  });

  it("[NODE-SAFE] is written into dist/ (here into a temp copy of the demos; the package's dist when built)", () => {
    for (const kind of ["components", "compositions"])
      cpSync(join(root, "src", "demos", kind), join(copy, "src", "demos", kind), {
        recursive: true,
      });
    writeRoutes(copy);
    const written = JSON.parse(readFileSync(join(copy, "dist", "routes.json"), "utf8"));
    expect(written).toEqual(routesOf(root));
    const built = join(root, "dist", "routes.json");
    if (existsSync(built)) expect(JSON.parse(readFileSync(built, "utf8"))).toEqual(written);
  });

  it("keeps every demo id a folder can be named, a digit-bearing one included, and only the JSON files", () => {
    const demos = join(copy, "src", "demos", "components");
    writeFileSync(join(demos, "detail-card-variant-1.json"), "{}");
    writeFileSync(join(demos, "h1.json"), "{}");
    writeFileSync(join(demos, "h1-note.json"), "{}");
    writeFileSync(join(demos, "notes.txt"), "");
    const ids = routesOf(copy).componentDemos.map(({ id }) => id);
    expect(ids).toContain("detail-card-variant-1");
    expect(ids).toContain("h1");
    expect(ids).not.toContain("notes");
    // In id order, as the registry sorts folders: `h1` before `h1-note` (a file name's `.json` sorts after a `-`).
    expect(ids).toEqual(ids.toSorted((a, b) => a.localeCompare(b)));
    expect(ids.indexOf("h1")).toBeLessThan(ids.indexOf("h1-note"));
  });
});
