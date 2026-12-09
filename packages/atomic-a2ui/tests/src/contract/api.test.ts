import { describe, expect, it } from "vite-plus/test";
import { z } from "zod";
import { schema } from "../../../src/contract/api.ts";

describe("a component's props schema", () => {
  const box = schema({ label: z.string().describe("the label") }, "a box");

  it("carries the description and the catalog's common mixin; the name comes from the folder, not from here", () => {
    expect(box.description).toBe("a box");
    expect("name" in box).toBe(false);
  });

  it("validates its own props and rejects unknown keys (strict)", () => {
    expect(box.parse({ label: "hi" })).toEqual({ label: "hi" });
    expect(() => box.parse({ label: "hi", extra: 1 })).toThrow();
  });
});
