import { z } from "zod";

export const SIZES = ["xxs", "xs", "sm", "md", "lg", "xl", "xxl"] as const;

export const size = () =>
  z.enum(SIZES).describe("Font size token, smallest to largest (md is body text).").optional();

export const FONT_SIZE: Record<(typeof SIZES)[number], string> = {
  xxs: "0.625rem",
  xs: "xs",
  sm: "sm",
  md: "md",
  lg: "lg",
  xl: "xl",
  xxl: "2xl",
};
