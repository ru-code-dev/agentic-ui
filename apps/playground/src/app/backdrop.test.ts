import { describe, expect, it } from "vite-plus/test";
import { KITS } from "../kits.ts";
import { BACKDROP_VAR, backdropStyleFor } from "./backdrop.ts";

const sources = import.meta.glob<string>(["../**/*.{ts,tsx,css}", "!../**/*.test.{ts,tsx}"], {
  query: "?raw",
  import: "default",
  eager: true,
});

describe("preview backdrop [PG-29]", () => {
  it("is the kit's page background, set once as a CSS variable", () => {
    expect(KITS.length).toBeGreaterThan(0);
    for (const kit of KITS) {
      const style = backdropStyleFor(kit) as Record<string, string>;
      expect(style[BACKDROP_VAR], kit.id).toBe(kit.theme.background);
    }
  });

  it("is never hardcoded in the playground (no #1a202c or gray.800 copies)", () => {
    expect(Object.keys(sources).length).toBeGreaterThan(50);
    const copies = Object.entries(sources)
      .filter(([, text]) => /#1a202c|gray\.800/i.test(text))
      .map(([path]) => path);
    expect(copies).toEqual([]);
  });
});
