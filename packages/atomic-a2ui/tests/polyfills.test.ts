import { describe, expect, it } from "vite-plus/test";

describe("the test environment's polyfills", () => {
  it("let a module that constructs a ResizeObserver at import load, as a component's UI library may", async () => {
    const loaded = await import("./support/observed.ts");
    expect(loaded.observer).toBeInstanceOf(ResizeObserver);
    expect(() => loaded.observer.observe(document.body)).not.toThrow();
  });
});
