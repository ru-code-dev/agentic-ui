import { specDef } from "@a2ui/web_core/catalog";
import { z } from "zod";

export const PIXELS = /^\d+px$/;
export const PERCENT = /^\d+%$/;

const pixels = z.string().regex(PIXELS) as unknown as z.ZodType<`${number}px`>;
const percent = z.string().regex(PERCENT) as unknown as z.ZodType<`${number}%`>;
const step = z.number().int().min(0);

interface ValueDef<T extends z.ZodTypeAny> {
  readonly name: string;
  readonly schema: T;
}

const define = <T extends z.ZodTypeAny>(
  name: string,
  description: string,
  schema: T,
): ValueDef<T> => ({ name, schema: specDef(name, schema.describe(description)) });

const use = <T extends z.ZodTypeAny>({ name, schema }: ValueDef<T>, description = ""): T =>
  schema.describe(`REF:#/$defs/${name}${description === "" ? "" : `|${description}`}`);

const LENGTH = define(
  "Length",
  "An integer n is n × 4px; a string carries its unit.",
  z.union([step, pixels, percent]),
);
const MARGIN_LENGTH = define(
  "MarginLength",
  'A length, or "auto" (the browser decides).',
  z.union([use(LENGTH), z.enum(["auto"])]),
);
const SIZE = define(
  "Size",
  "A margin length, or the content's own size.",
  z.union([use(MARGIN_LENGTH), z.enum(["fit-content", "min-content", "max-content"])]),
);
const MAX_SIZE = define(
  "MaxSize",
  'A size, or "none" (no limit).',
  z.union([use(SIZE), z.enum(["none"])]),
);
const RADIUS = define(
  "Radius",
  "A corner radius: a token, none to round, or exact pixels.",
  z.union([z.enum(["none", "sm", "md", "lg", "xl", "full"]), pixels]),
);
const SHADOW = define(
  "Shadow",
  "A drop shadow, none to largest.",
  z.enum(["none", "sm", "md", "lg", "xl"]),
);

export const VALUE_DEFS: readonly z.ZodTypeAny[] = [
  LENGTH,
  MARGIN_LENGTH,
  SIZE,
  MAX_SIZE,
  RADIUS,
  SHADOW,
].map((def) => def.schema);

export const STYLE = {
  p: use(LENGTH, "Padding on all sides."),
  px: use(LENGTH, "Left and right padding."),
  py: use(LENGTH, "Top and bottom padding."),
  pt: use(LENGTH, "Top padding."),
  pb: use(LENGTH, "Bottom padding."),
  pl: use(LENGTH, "Left padding."),
  pr: use(LENGTH, "Right padding."),
  m: use(MARGIN_LENGTH, "Margin on all sides."),
  mx: use(MARGIN_LENGTH, "Left and right margin."),
  my: use(MARGIN_LENGTH, "Top and bottom margin."),
  mt: use(MARGIN_LENGTH, "Top margin."),
  mb: use(MARGIN_LENGTH, "Bottom margin."),
  ml: use(MARGIN_LENGTH, "Left margin."),
  mr: use(MARGIN_LENGTH, "Right margin."),
  gap: use(LENGTH, "Gap between children."),
  w: use(SIZE, "Width."),
  h: use(SIZE, "Height."),
  minW: use(SIZE, "Minimum width."),
  minH: use(SIZE, "Minimum height."),
  maxW: use(MAX_SIZE, "Maximum width."),
  maxH: use(MAX_SIZE, "Maximum height."),
  borderRadius: use(RADIUS, "Corner radius."),
  shadow: use(SHADOW, "Drop shadow."),
} as const;

export type StyleKey = keyof typeof STYLE;

export const STYLE_KEYS = Object.keys(STYLE) as StyleKey[];

export const isStyleKey = (name: string): name is StyleKey => Object.hasOwn(STYLE, name);

export const GROUPS = {
  Padding: ["p", "px", "py", "pt", "pb", "pl", "pr"],
  Margin: ["m", "mx", "my", "mt", "mb", "ml", "mr"],
  Gap: ["gap"],
  Dimensions: ["w", "h", "minW", "minH", "maxW", "maxH"],
  Surface: ["borderRadius", "shadow"],
} as const satisfies Record<string, readonly StyleKey[]>;

export type StyleGroup = keyof typeof GROUPS;

export const PADDING = GROUPS.Padding;
export const MARGIN = GROUPS.Margin;
export const GAP = GROUPS.Gap;
export const DIMENSIONS = GROUPS.Dimensions;
export const SURFACE = GROUPS.Surface;

export type StyleProps = { [K in StyleKey]?: z.infer<(typeof STYLE)[K]> };

type StyleArg = StyleKey | readonly StyleKey[];
type KeysOf<A extends StyleArg> = A extends readonly (infer K extends StyleKey)[] ? K : A;

export function styleProps<A extends readonly StyleArg[]>(
  ...args: A
): { [P in KeysOf<A[number]>]: z.ZodOptional<(typeof STYLE)[P]> } {
  const keys = args.flatMap((arg) => (typeof arg === "string" ? [arg] : arg));
  return Object.fromEntries(keys.map((key) => [key, STYLE[key].optional()])) as {
    [P in KeysOf<A[number]>]: z.ZodOptional<(typeof STYLE)[P]>;
  };
}

const MIXINS = Object.entries(GROUPS).map(([name, keys]) => ({
  keys: keys as readonly StyleKey[],
  mixin: specDef(name, z.object(styleProps(keys))),
}));

const holdsStyle = (shape: z.ZodRawShape, key: StyleKey): boolean => {
  const prop = shape[key];
  return prop instanceof z.ZodOptional && prop.unwrap() === STYLE[key];
};

export const styleGroups = (shape: z.ZodRawShape): readonly z.ZodTypeAny[] =>
  MIXINS.filter(({ keys }) => keys.every((key) => holdsStyle(shape, key))).map(
    ({ mixin }) => mixin,
  );

export function pickStyle(props: Record<string, unknown>): StyleProps {
  const picked: Record<string, unknown> = {};
  for (const key of STYLE_KEYS) if (props[key] !== undefined) picked[key] = props[key];
  return picked as StyleProps;
}
