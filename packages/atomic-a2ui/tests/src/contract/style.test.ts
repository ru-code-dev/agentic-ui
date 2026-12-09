import { describe, expect, expectTypeOf, it } from "vite-plus/test";
import { z } from "zod";
import { schema } from "../../../src/contract/api.ts";
import { Catalog } from "@a2ui/web_core/v0_9";
import {
  CATALOG_ID,
  CATALOG_OPTIONS,
  contract,
  PROTOCOL_VERSION,
} from "../../../src/contract/catalog.ts";
import {
  DIMENSIONS,
  GAP,
  GROUPS,
  MARGIN,
  PADDING,
  pickStyle,
  STYLE,
  STYLE_KEYS,
  styleGroups,
  styleProps,
  SURFACE,
} from "../../../src/contract/style.ts";

const accepts = (key: keyof typeof STYLE, value: unknown): boolean =>
  STYLE[key].safeParse(value).success;

describe("style vocabulary", () => {
  it("builds a schema shape from groups and single keys mixed, each key once", () => {
    const shape = styleProps(MARGIN, "w", GAP);
    expect(Object.keys(shape)).toEqual([...MARGIN, "w", "gap"]);
    expectTypeOf(shape).toHaveProperty("mt");
    expectTypeOf(shape).toHaveProperty("w");
    expectTypeOf(shape).toHaveProperty("gap");
    expectTypeOf(shape).not.toHaveProperty("p");
    expect(styleProps("pl", "pr").pl.parse(undefined)).toBeUndefined();
  });

  it("every group is a list of STYLE keys with no overlap (a key may belong to no group), and each group constant is its group", () => {
    const listed = Object.values(GROUPS).flat();
    expect(new Set(listed).size).toBe(listed.length);
    for (const key of listed) expect(STYLE_KEYS).toContain(key);
    for (const constant of [PADDING, MARGIN, GAP, DIMENSIONS, SURFACE])
      expect(Object.values(GROUPS)).toContain(constant);
  });

  it("pickStyle keeps only defined style props and drops everything else", () => {
    expect(pickStyle({ m: 4, w: "240px", shadow: "md", label: "ignored", mt: undefined })).toEqual({
      m: 4,
      w: "240px",
      shadow: "md",
    });
  });

  it("a padding or gap length is a non-negative integer step, pixels or a percentage; nothing else", () => {
    for (const key of [...PADDING, ...GAP]) {
      for (const value of [0, 4, 16, "0px", "240px", "50%", "100%"])
        expect(accepts(key, value), `${key}=${value}`).toBe(true);
      for (const value of [
        "4",
        1.5,
        -1,
        "auto",
        "12rem",
        "px",
        "50 %",
        "4px ",
        "4pxx",
        "x4px",
        "4px;",
        "4%%",
        "fit-content",
        "none",
        true,
        null,
      ])
        expect(accepts(key, value), `${key}=${value}`).toBe(false);
    }
  });

  it("a margin takes the same forms and auto", () => {
    for (const key of MARGIN) {
      for (const value of [0, 2, "8px", "10%", "auto"])
        expect(accepts(key, value), `${key}=${value}`).toBe(true);
      for (const value of ["2", "fit-content", "none", "auto "])
        expect(accepts(key, value), `${key}=${value}`).toBe(false);
    }
  });

  it("w, h, minW, minH take a margin's forms and the content keywords; maxW and maxH also none", () => {
    for (const key of ["w", "h", "minW", "minH"] as const) {
      for (const value of [
        0,
        60,
        "240px",
        "100%",
        "auto",
        "fit-content",
        "min-content",
        "max-content",
      ])
        expect(accepts(key, value), `${key}=${value}`).toBe(true);
      for (const value of ["none", "full", "xs", "60"])
        expect(accepts(key, value), `${key}=${value}`).toBe(false);
    }
    for (const key of ["maxW", "maxH"] as const) {
      for (const value of [0, "240px", "100%", "auto", "max-content", "none"])
        expect(accepts(key, value), `${key}=${value}`).toBe(true);
      for (const value of ["full", "xl", "1rem"])
        expect(accepts(key, value), `${key}=${value}`).toBe(false);
    }
  });

  it("a radius is one of its tokens or pixels; a shadow one of its tokens", () => {
    for (const value of ["none", "sm", "md", "lg", "xl", "full", "12px"])
      expect(accepts("borderRadius", value)).toBe(true);
    for (const value of ["2xl", "round", 4, "50%"])
      expect(accepts("borderRadius", value)).toBe(false);
    for (const value of ["none", "sm", "md", "lg", "xl"])
      expect(accepts("shadow", value)).toBe(true);
    for (const value of ["2xl", "full", "4px", 1]) expect(accepts("shadow", value)).toBe(false);
  });

  it("a shape that holds every key of a group references the group's definition; a partial group stays inline", () => {
    const whole = styleGroups(styleProps(MARGIN, "w"));
    expect(whole).toHaveLength(1);
    expect(styleGroups(styleProps("m", "mx", "my", "mt", "mb", "ml", "mr"))).toEqual(whole);
    expect(styleGroups(styleProps(PADDING, DIMENSIONS, SURFACE, GAP))).toHaveLength(4);
    expect(styleGroups(styleProps("m", "mx", "w"))).toEqual([]);
    expect(styleGroups({ text: z.string() })).toEqual([]);
  });

  it("[ATOMIC-R17] a component's own prop that only shares a group key's name is no group: the author's schema stays inline", () => {
    const own = { gap: z.enum(["tight", "loose"]).describe("Space between the items.") };
    expect(styleGroups(own)).toEqual([]);
    expect(styleGroups({ ...styleProps(MARGIN), ...own })).toEqual(styleGroups(styleProps(MARGIN)));
    expect(styleGroups({ gap: STYLE.gap })).toEqual([]);
    expect(styleGroups({ gap: own.gap.optional() }), "an optional own prop").toEqual([]);
    const api = { name: "Stack", schema: schema({ ...own, text: z.string() }, "test") };
    const json = new Catalog(CATALOG_ID, PROTOCOL_VERSION, [api], [], CATALOG_OPTIONS).toJson() as {
      components: Record<string, { allOf: ({ $ref?: string } & Record<string, unknown>)[] }>;
    };
    const parts = json.components["Stack"]?.allOf ?? [];
    expect(parts.map((part) => part.$ref ?? "own")).toEqual([
      "https://a2ui.org/specification/v0_9/common_types.json#/$defs/ComponentCommon",
      "own",
    ]);
    expect(parts.at(-1)).toMatchObject({
      properties: { gap: { enum: ["tight", "loose"], description: "Space between the items." } },
      required: ["component", "gap", "text"],
    });
  });

  it("[SV-C21] the catalog writes a group once in $defs, each prop a $ref to a value definition, and a component references its groups while a single prop stays inline", () => {
    const json = contract.toJson() as {
      $defs: Record<string, { properties?: Record<string, { $ref?: string }> }>;
      components: Record<string, { allOf: ({ $ref?: string } & Record<string, unknown>)[] }>;
    };
    const defs = json.$defs;
    for (const [name, keys] of Object.entries(GROUPS)) {
      const group = defs[name]?.properties ?? {};
      expect(Object.keys(group), name).toEqual([...keys]);
      for (const [key, prop] of Object.entries(group)) {
        const target = prop.$ref?.replace("#/$defs/", "") ?? "";
        expect(defs[target], `${name}.${key} → ${prop.$ref}`).toBeDefined();
        expect(defs[target]?.properties, `${name}.${key} → a value, not a group`).toBeUndefined();
      }
    }
    const one = schema({ ...styleProps(MARGIN, "w"), text: z.string() }, "test");
    const doc = JSON.stringify(json);
    expect(doc).toContain('"$ref":"#/$defs/Margin"');
    expect(doc).not.toContain("common_types.json#/$defs/Margin");
    for (const [name, api] of Object.entries(json.components)) {
      const own = api.allOf.find((part) => part.$ref === undefined) as {
        properties: Record<string, { $ref?: string }>;
      };
      for (const group of api.allOf.flatMap((part) =>
        part.$ref?.startsWith("#/$defs/") ? [part.$ref] : [],
      ))
        for (const key of Object.keys(defs[group.replace("#/$defs/", "")]?.properties ?? {}))
          expect(Object.keys(own.properties), `${name} inlines ${key} of ${group}`).not.toContain(
            key,
          );
    }
    expect(one.shape.w).toBeDefined();
  });
});
