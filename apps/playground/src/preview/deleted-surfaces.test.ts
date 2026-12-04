import { describe, expect, it } from "vite-plus/test";
import { carriesUi, deletedSurfaces } from "./deleted-surfaces.ts";

describe("deletedSurfaces [FX-02]", () => {
  it("names the surfaces a reply deletes, in order, and ignores every other message and malformed ids", () => {
    expect(
      deletedSurfaces([
        { version: "v0.9", deleteSurface: { surfaceId: "a" } },
        { version: "v0.9", createSurface: { surfaceId: "b", catalogId: "c" } },
        { version: "v0.9", deleteSurface: { surfaceId: 7 } },
        { version: "v0.9", deleteSurface: { surfaceId: "b" } },
        null,
      ]),
    ).toEqual(["a", "b"]);
  });
});

describe("carriesUi [FX-02]", () => {
  it("is false for a reply of deletes only (and for none), true as soon as any other message is there", () => {
    const remove = { version: "v0.9", deleteSurface: { surfaceId: "a" } };
    expect(carriesUi([])).toBe(false);
    expect(carriesUi([remove, remove])).toBe(false);
    expect(
      carriesUi([remove, { version: "v0.9", createSurface: { surfaceId: "a", catalogId: "c" } }]),
    ).toBe(true);
  });
});
