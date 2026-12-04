import { z } from "zod";

const SPACE = ["0", "1", "2", "3", "4", "5", "6", "8", "10", "12", "16"] as const;
const RADIUS = ["none", "sm", "md", "lg", "xl", "2xl", "full"] as const;
const WIDTH = ["auto", "full", "xs", "sm", "md", "lg", "xl"] as const;

export const PIXELS = /^\d+px$/;

const pixels = z.string().regex(PIXELS) as unknown as z.ZodType<`${number}px`>;

const space = (where: string) =>
  z.enum(SPACE).describe(`${where} in spacing tokens (e.g. "4" = 1rem).`);

const width = (what: string) =>
  z
    .union([z.enum(WIDTH), pixels])
    .describe(`${what}: a size token ("full" = 100%), or an exact pixel value like "240px".`);

export const STYLE = {
  p: space("Padding on all sides"),
  px: space("Left and right padding"),
  py: space("Top and bottom padding"),
  pt: space("Top padding"),
  pb: space("Bottom padding"),
  pl: space("Left padding"),
  pr: space("Right padding"),
  m: space("Margin on all sides"),
  mx: space("Left and right margin"),
  my: space("Top and bottom margin"),
  mt: space("Top margin"),
  mb: space("Bottom margin"),
  ml: space("Left margin"),
  mr: space("Right margin"),
  gap: space("Gap between children"),
  borderRadius: z.enum(RADIUS).describe("Corner radius token."),
  w: width("Width"),
  maxW: width("Maximum width"),
  minW: width("Minimum width"),
} as const;

export type StyleKey = keyof typeof STYLE;

export const STYLE_KEYS = Object.keys(STYLE) as StyleKey[];

export const isStyleKey = (name: string): name is StyleKey => Object.hasOwn(STYLE, name);

export const LAYOUT = [
  "p",
  "px",
  "py",
  "pt",
  "pb",
  "pl",
  "pr",
  "m",
  "mx",
  "my",
  "mt",
  "mb",
  "ml",
  "mr",
  "gap",
  "borderRadius",
  "w",
  "maxW",
  "minW",
] as const satisfies readonly StyleKey[];

export const MARGIN = [
  "m",
  "mx",
  "my",
  "mt",
  "mb",
  "ml",
  "mr",
] as const satisfies readonly StyleKey[];

export type StyleProps = { [K in StyleKey]?: z.infer<(typeof STYLE)[K]> };

export function styleProps<K extends StyleKey>(
  ...keys: readonly K[]
): { [P in K]: z.ZodOptional<(typeof STYLE)[P]> } {
  return Object.fromEntries(keys.map((key) => [key, STYLE[key].optional()])) as {
    [P in K]: z.ZodOptional<(typeof STYLE)[P]>;
  };
}

export function pickStyle(props: Record<string, unknown>): StyleProps {
  const picked: Record<string, unknown> = {};
  for (const key of STYLE_KEYS) if (props[key] !== undefined) picked[key] = props[key];
  return picked as StyleProps;
}
