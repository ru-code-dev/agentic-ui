import { z } from "zod";

export const SIZES = ["xxs", "xs", "sm", "md", "lg", "xl", "xxl"] as const;

export const size = () =>
  z.enum(SIZES).describe("Font size token, smallest to largest (md is body text).").optional();
