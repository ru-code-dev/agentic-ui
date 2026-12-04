import { describe, expect, it, vi } from "vite-plus/test";

describe("importing the kit", () => {
  it("leaves the host's document and error console alone (Chakra's toaster is created on first use, not at import)", async () => {
    const error = vi.spyOn(console, "error");
    const warn = vi.spyOn(console, "warn");
    const before = document.body.innerHTML;
    await import("../../src/index.ts");
    expect(document.body.innerHTML).toBe(before);
    expect(error.mock.calls).toEqual([]);
    warn.mockClear();
  });
});
