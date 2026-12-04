import { describe, expect, it } from "vite-plus/test";

const entry = await import("../../src/index.ts");

describe("consumer entry", () => {
  it("exports exactly the consumer api", () => {
    expect(Object.keys(entry).toSorted()).toEqual([
      "A2UIStore",
      "A2UISurface",
      "useA2UIStore",
      "validate",
    ]);
  });
});
