import type { CSSProperties } from "react";
import type { SIZES } from "../contract/size.ts";
import type { StyleProps } from "../contract/style.ts";

type Radius = Exclude<NonNullable<StyleProps["borderRadius"]>, `${number}px`>;
type Shadow = NonNullable<StyleProps["shadow"]>;
type Size = (typeof SIZES)[number];

export const RADIUS: Record<Radius, string> = {
  none: "0",
  sm: "2px",
  md: "6px",
  lg: "8px",
  xl: "12px",
  full: "9999px",
};

export const SHADOW: Record<Shadow, string> = {
  none: "none",
  sm: "0 1px 2px 0 rgba(0, 0, 0, 0.05)",
  md: "0 4px 6px -1px rgba(0, 0, 0, 0.1), 0 2px 4px -1px rgba(0, 0, 0, 0.06)",
  lg: "0 10px 15px -3px rgba(0, 0, 0, 0.1), 0 4px 6px -2px rgba(0, 0, 0, 0.05)",
  xl: "0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04)",
};

export const FONT_SIZE: Record<Size, string> = {
  xxs: "10px",
  xs: "12px",
  sm: "14px",
  md: "16px",
  lg: "18px",
  xl: "20px",
  xxl: "24px",
};

export const HEADING: CSSProperties = {
  fontWeight: 700,
  lineHeight: 1.2,
};

export const MUTED = "#718096";

export const NO_MARGIN: CSSProperties = {
  marginTop: 0,
  marginRight: 0,
  marginBottom: 0,
  marginLeft: 0,
};
