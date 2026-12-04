import { describe, expect, it } from "vite-plus/test";

const entry = await import("../src/index.ts");

describe("package entry", () => {
  it("exports what the playground reads from the package", () => {
    expect(Object.keys(entry).toSorted()).toEqual(["atomicKit"]);
  });
});
