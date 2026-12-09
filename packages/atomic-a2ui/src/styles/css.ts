import type { CSSProperties } from "react";
import { pickStyle, type StyleKey } from "../contract/style.ts";
import { RADIUS, SHADOW } from "./tokens.ts";

type Value = number | string;

const length = (value: Value): string => (typeof value === "number" ? `${value * 4}px` : value);

const sides =
  (box: "padding" | "margin", names: readonly string[]) =>
  (value: Value): Record<string, string> =>
    Object.fromEntries(names.map((side) => [`${box}${side}`, length(value)]));

const one =
  (property: string, css: (value: Value) => string = length) =>
  (value: Value): Record<string, string> => ({ [property]: css(value) });

const ALL = ["Top", "Right", "Bottom", "Left"];

const CSS: Record<StyleKey, (value: Value) => Record<string, string>> = {
  p: sides("padding", ALL),
  px: sides("padding", ["Left", "Right"]),
  py: sides("padding", ["Top", "Bottom"]),
  pt: sides("padding", ["Top"]),
  pb: sides("padding", ["Bottom"]),
  pl: sides("padding", ["Left"]),
  pr: sides("padding", ["Right"]),
  m: sides("margin", ALL),
  mx: sides("margin", ["Left", "Right"]),
  my: sides("margin", ["Top", "Bottom"]),
  mt: sides("margin", ["Top"]),
  mb: sides("margin", ["Bottom"]),
  ml: sides("margin", ["Left"]),
  mr: sides("margin", ["Right"]),
  gap: one("gap"),
  w: one("width"),
  h: one("height"),
  minW: one("minWidth"),
  minH: one("minHeight"),
  maxW: one("maxWidth"),
  maxH: one("maxHeight"),
  borderRadius: one(
    "borderRadius",
    (value) => RADIUS[value as keyof typeof RADIUS] ?? length(value),
  ),
  shadow: one("boxShadow", (value) => SHADOW[value as keyof typeof SHADOW]),
};

export function cssOf(props: Record<string, unknown>): CSSProperties {
  const css: Record<string, string> = {};
  for (const [key, value] of Object.entries(pickStyle(props)) as [StyleKey, Value][])
    Object.assign(css, CSS[key](value));
  return css;
}
