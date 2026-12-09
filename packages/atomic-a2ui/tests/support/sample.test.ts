import { z } from "zod";
import { describe, expect, it } from "vite-plus/test";
import { schema } from "../../src/contract/api.ts";
import { enumOptions, minimalInstance, sampleOf } from "./sample.ts";

describe("the snapshot test's minimal instance", () => {
  it("gives a required number its smallest value: its `min`, or 0 without one", () => {
    const instance = minimalInstance(
      schema(
        {
          columns: z.number().int().min(2).max(12).describe("columns"),
          rows: z.number().int().describe("rows"),
          ratio: z.number().min(0.5).optional().describe("ratio"),
        },
        "a fixture",
      ),
    );
    expect(instance).toEqual({ columns: 2, rows: 0 });
    expect(sampleOf(z.number().min(3), "n")).toBe(3);
    expect(sampleOf(z.number().max(3), "n")).toBe(0);
  });

  it("samples each kind of prop from its structure: the name for a string, the first token or option, an empty list, the required fields", () => {
    expect(sampleOf(z.string(), "text")).toBe("text");
    expect(sampleOf(z.enum(["sm", "md"]), "size")).toBe("sm");
    expect(sampleOf(z.union([z.literal("a"), z.string()]), "u")).toBe("a");
    expect(sampleOf(z.array(z.string()), "children")).toEqual([]);
    expect(sampleOf(z.object({ a: z.string(), b: z.number().min(1).optional() }), "o")).toEqual({
      a: "a",
    });
    expect(sampleOf(z.string().optional().default("x"), "d")).toBe("d");
    expect(sampleOf(z.date(), "when")).toBeUndefined();
  });

  it("lists the tokens of an enum prop through optional and default, and nothing for another prop", () => {
    expect(enumOptions(z.enum(["sm", "md"]).optional())).toEqual(["sm", "md"]);
    expect(enumOptions(z.enum(["a"]).default("a"))).toEqual(["a"]);
    expect(enumOptions(z.number())).toBeUndefined();
    expect(enumOptions(undefined)).toBeUndefined();
  });
});
