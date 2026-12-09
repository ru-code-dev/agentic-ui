import { describe, expect, it } from "vite-plus/test";
import { validate, type ValidationResult } from "../../../src/validation/validate.ts";
import { create, components } from "../../support/render.tsx";

const errorsOf = (result: ValidationResult) => (result.ok ? [] : result.errors).join(" ");
const surface = (...list: object[]) => [create("s"), components("s", list)];
const box = (extra: object) => surface({ id: "root", component: "Box", ...extra });

describe("validate: the style props' value forms (the test-only Box holds every group)", () => {
  it("[SV-C21, ATOMIC-R17] on a component with style groups: every group prop takes every form of its value definition, a wrong form is refused at that prop, an unknown prop too", () => {
    const LENGTH = [0, 4, 16, "12px", "50%"];
    const MARGIN = [...LENGTH, "auto"];
    const SIZE = [...MARGIN, "fit-content", "min-content", "max-content"];
    const MAX = [...SIZE, "none"];
    const RADIUS = ["none", "sm", "md", "lg", "xl", "full", "12px"];
    const SHADOW = ["none", "sm", "md", "lg", "xl"];
    const forms: Record<string, readonly unknown[]> = {
      p: LENGTH,
      px: LENGTH,
      py: LENGTH,
      pt: LENGTH,
      pb: LENGTH,
      pl: LENGTH,
      pr: LENGTH,
      gap: LENGTH,
      m: MARGIN,
      mx: MARGIN,
      my: MARGIN,
      mt: MARGIN,
      mb: MARGIN,
      ml: MARGIN,
      mr: MARGIN,
      w: SIZE,
      h: SIZE,
      minW: SIZE,
      minH: SIZE,
      maxW: MAX,
      maxH: MAX,
      borderRadius: RADIUS,
      shadow: SHADOW,
    };
    const wrong = [
      "4",
      "16",
      -1,
      1.5,
      true,
      null,
      "no-such-token",
      "12rem",
      "2xl",
      "full ",
      { path: "/x" },
    ];
    for (const [key, values] of Object.entries(forms)) {
      for (const value of values)
        expect(validate(box({ [key]: value })).ok, `${key}=${String(value)}`).toBe(true);
      for (const value of wrong) {
        const result = validate(box({ [key]: value }));
        expect(result.ok, `${key}=${JSON.stringify(value)}`).toBe(false);
        expect(errorsOf(result), `${key}=${JSON.stringify(value)} names the prop`).toContain(key);
      }
    }
    expect(errorsOf(validate(box({ gap: 2, bogus: 1 })))).toContain("bogus");
    expect(
      errorsOf(validate(surface({ id: "root", component: "Label", text: "x", shadow: "md" }))),
    ).toContain("shadow");
  });
});
