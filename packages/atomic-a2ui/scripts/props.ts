import { z } from "zod";
import { contract } from "../src/contract/catalog.ts";
import { isStyleKey, PERCENT, PIXELS } from "../src/contract/style.ts";

interface Value {
  readonly type?: string | undefined;
  readonly enum?: readonly string[] | undefined;
  readonly oneOf?: readonly Value[] | undefined;
  readonly $ref?: string | undefined;
  readonly pattern?: string | undefined;
  readonly minimum?: number | undefined;
  readonly maximum?: number | undefined;
  readonly description?: string | undefined;
}

const valueSchema: z.ZodType<Value> = z.lazy(() =>
  z.object({
    type: z.string().optional(),
    enum: z.array(z.string()).optional(),
    oneOf: z.array(valueSchema).optional(),
    $ref: z.string().optional(),
    pattern: z.string().optional(),
    minimum: z.number().optional(),
    maximum: z.number().optional(),
    description: z.string().optional(),
  }),
);

const shapeSchema = z.object({
  description: z.string().optional(),
  properties: z.record(z.string(), valueSchema),
  required: z.array(z.string()).optional(),
});

const groupSchema = z.object({
  properties: z.record(
    z.string(),
    z.object({ $ref: z.string(), description: z.string().optional() }),
  ),
});

const componentSchema = z.object({
  allOf: z.array(z.union([z.object({ $ref: z.string() }), shapeSchema])),
});

const catalogSchema = z.object({
  components: z.record(z.string(), componentSchema),
  $defs: z.record(z.string(), z.unknown()),
});

export type ComponentNode = z.infer<typeof componentSchema>;

export type Defs = Readonly<Record<string, unknown>>;

/** One property of a component as the docs and the prompt show it: its values, description, whether it is required or a style prop, and the style group it comes from (none for an own prop). */
export interface PropInfo {
  readonly name: string;
  readonly values: string;
  readonly description: string;
  readonly required: boolean;
  readonly style: boolean;
  readonly group?: string | undefined;
}

export interface ValueInfo {
  readonly name: string;
  readonly values: string;
  readonly description: string;
}

export interface GroupProp extends PropInfo {
  readonly value: string;
}

export interface GroupInfo {
  readonly name: string;
  readonly props: readonly GroupProp[];
}

export interface ComponentInfo {
  readonly name: string;
  readonly description: string;
  readonly props: readonly PropInfo[];
  readonly groups: readonly string[];
}

const LOCAL = "#/$defs/";

export const words = (name: string): string =>
  name.replace(/(?<=[a-z])(?=[A-Z])/g, " ").toLowerCase();

const refValues = (ref: string): string => {
  if (ref.endsWith("ChildList")) return "child ids (array) or one template { componentId, path }";
  if (ref.endsWith("Action")) return 'action event { "event": { "name", "context" } }';
  return 'text, or a binding { "path": "/..." }';
};

const integerValues = ({ minimum, maximum }: Value): string =>
  minimum !== undefined && maximum !== undefined ? `integer ${minimum}–${maximum}` : "integer";

const localDef = (defs: Defs, ref: string): Value | undefined =>
  ref.startsWith(LOCAL) ? valueSchema.parse(defs[ref.slice(LOCAL.length)]) : undefined;

const values = (node: Value, defs: Defs, expand: boolean): string => {
  if (node.enum !== undefined) return node.enum.map((token) => `"${token}"`).join(" | ");
  if (node.oneOf !== undefined)
    return node.oneOf.map((sub) => values(sub, defs, expand)).join(" | ");
  if (node.pattern === PIXELS.source) return '"<n>px"';
  if (node.pattern === PERCENT.source) return '"<n>%"';
  if (node.$ref !== undefined) {
    const def = localDef(defs, node.$ref);
    if (def === undefined) return refValues(node.$ref);
    return expand ? values(def, defs, true) : words(node.$ref.slice(LOCAL.length));
  }
  if (node.type === "integer") return integerValues(node);
  return node.type ?? "string";
};

const propInfo = (
  name: string,
  value: Value,
  defs: Defs,
  required: ReadonlySet<string>,
): PropInfo => ({
  name,
  values: values(value, defs, true),
  description: value.description ?? "",
  required: required.has(name),
  style: isStyleKey(name) && value.$ref !== undefined && value.$ref.startsWith(LOCAL),
});

const groupProps = (defs: Defs, name: string): readonly GroupProp[] =>
  Object.entries(groupSchema.parse(defs[name]).properties).map(([prop, value]) =>
    Object.assign(propInfo(prop, value, defs, new Set()), {
      group: words(name),
      value: words(value.$ref.slice(LOCAL.length)),
    }),
  );

export const describeComponent = (name: string, node: ComponentNode, defs: Defs): ComponentInfo => {
  const groups = node.allOf.flatMap((part) =>
    "$ref" in part && part.$ref.startsWith(LOCAL) ? [part.$ref.slice(LOCAL.length)] : [],
  );
  const shape = node.allOf.find((part) => "properties" in part) ?? { properties: {} };
  const required = new Set(shape.required);
  const own = Object.entries(shape.properties)
    .filter(([prop]) => prop !== "component")
    .map(([prop, value]) => propInfo(prop, value, defs, required));
  const inherited = groups.flatMap((group) => groupProps(defs, group));
  const props = [...own, ...inherited].toSorted((a, b) => Number(a.style) - Number(b.style));
  return { name, description: shape.description ?? "", props, groups: groups.map(words) };
};

const document = () => catalogSchema.parse(contract.toJson());

/**
 * Describes every component of the contract, read from the catalog the validator uses.
 * @returns each component with its description, its props (`name`, `values`, `description`, `required`, `style`) and the names of its style groups.
 */
export const describeComponents = (): readonly ComponentInfo[] => {
  const { components, $defs } = document();
  return Object.entries(components).map(([name, node]) => describeComponent(name, node, $defs));
};

const isGroup = (def: unknown): boolean => groupSchema.safeParse(def).success;

export function describeStyles($defs: Defs = document().$defs): {
  values: readonly ValueInfo[];
  groups: readonly GroupInfo[];
} {
  const names = Object.keys($defs).filter(
    (name) => !["theme", "anyComponent", "anyFunction"].includes(name),
  );
  return {
    values: names
      .filter((name) => !isGroup($defs[name]))
      .map((name) => {
        const def = valueSchema.parse($defs[name]);
        return {
          name: words(name),
          values: values(def, $defs, false),
          description: def.description ?? "",
        };
      }),
    groups: names
      .filter((name) => isGroup($defs[name]))
      .map((name) => ({ name: words(name), props: groupProps($defs, name) })),
  };
}
