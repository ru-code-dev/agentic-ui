import { describe, expect, expectTypeOf, it } from "vite-plus/test";
import {
  pickStyle,
  styleProps,
  type StyleKey,
  type StyleProps,
} from "../../../src/contract/style.ts";

describe("style vocabulary", () => {
  it("allows the full padding and margin families plus gap, radius and width", () => {
    expectTypeOf<StyleKey>().toEqualTypeOf<
      | "p"
      | "px"
      | "py"
      | "pt"
      | "pb"
      | "pl"
      | "pr"
      | "m"
      | "mx"
      | "my"
      | "mt"
      | "mb"
      | "ml"
      | "mr"
      | "gap"
      | "borderRadius"
      | "w"
      | "maxW"
      | "minW"
    >();
  });

  it("builds a schema shape from the chosen known keys", () => {
    const shape = styleProps("pl", "pr", "ml", "mr", "w");
    expect(Object.keys(shape).toSorted()).toEqual(["ml", "mr", "pl", "pr", "w"]);
    expectTypeOf(shape).toHaveProperty("pl");
    expectTypeOf(shape).toHaveProperty("w");
  });

  it("treats an unknown key as outside the accepted set", () => {
    expectTypeOf<"bogus" extends StyleKey ? true : false>().toEqualTypeOf<false>();
    expectTypeOf<"pl" extends StyleKey ? true : false>().toEqualTypeOf<true>();
  });

  it("pickStyle keeps only defined style props and drops everything else", () => {
    expect(pickStyle({ m: "4", w: "240px", label: "ignored", mt: undefined })).toEqual({
      m: "4",
      w: "240px",
    });
  });

  it("types width props as their tokens plus a pixel value, never plain string", () => {
    expectTypeOf<StyleProps["w"]>().toEqualTypeOf<
      "auto" | "full" | "xs" | "sm" | "md" | "lg" | "xl" | `${number}px` | undefined
    >();
  });

  it("styleProps builds parseable Zod fields for width tokens and exact pixels", () => {
    const shape = styleProps("w");
    expect(shape.w.parse("full")).toBe("full");
    expect(shape.w.parse("240px")).toBe("240px");
    expect(() => shape.w.parse("12rem")).toThrow();
    expect(() => shape.w.parse(undefined)).not.toThrow();
  });

  it("styleProps builds a radius field limited to the radius tokens", () => {
    const shape = styleProps("borderRadius");
    expect(shape.borderRadius.parse("2xl")).toBe("2xl");
    expect(() => shape.borderRadius.parse("round")).toThrow();
  });
});
