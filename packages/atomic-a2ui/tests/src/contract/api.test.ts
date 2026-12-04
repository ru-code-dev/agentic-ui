import { describe, expect, it } from "vite-plus/test";
import { z } from "zod";
import { api } from "../../../src/contract/api.ts";

describe("api envelope", () => {
  const Box = api("Box", { label: z.string().describe("the label") }, "a box");

  it("names the component and describes it", () => {
    expect(Box.name).toBe("Box");
    expect(Box.schema.description).toBe("a box");
  });

  it("validates its own props and rejects unknown keys (strict)", () => {
    expect(Box.schema.parse({ label: "hi" })).toEqual({ label: "hi" });
    expect(() => Box.schema.parse({ label: "hi", extra: 1 })).toThrow();
  });
});
