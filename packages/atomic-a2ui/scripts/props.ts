import { z } from "zod";
import { contract } from "../src/contract/catalog.ts";
import { isStyleKey, PIXELS } from "../src/contract/style.ts";

interface Value {
  readonly type?: string | undefined;
  readonly enum?: readonly string[] | undefined;
  readonly oneOf?: readonly Value[] | undefined;
  readonly $ref?: string | undefined;
  readonly pattern?: string | undefined;
  readonly minimum?: number | undefined;
  readonly maximum?: number | undefined;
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
  }),
);

const componentSchema = z.object({
  allOf: z.tuple([
    z.unknown(),
    z.object({
      description: z.string(),
      properties: z.record(
        z.string(),
        valueSchema.and(z.object({ description: z.string().optional() })),
      ),
      required: z.array(z.string()).optional(),
    }),
  ]),
});

export type ComponentNode = z.infer<typeof componentSchema>;

/** One property of a component as the docs and the prompt show it: its values, description and whether it is required or a style prop. */
export interface PropInfo {
  readonly name: string;
  readonly values: string;
  readonly description: string;
  readonly required: boolean;
  readonly style: boolean;
}

export interface ComponentInfo {
  readonly name: string;
  readonly description: string;
  readonly props: readonly PropInfo[];
}

const refValues = (ref: string): string => {
  if (ref.endsWith("ChildList")) return "child ids (array) or one template { componentId, path }";
  if (ref.endsWith("Action")) return 'action event { "event": { "name", "context" } }';
  return 'text, or a binding { "path": "/..." }';
};

const integerValues = ({ minimum, maximum }: Value): string =>
  minimum !== undefined && maximum !== undefined ? `integer ${minimum}–${maximum}` : "integer";

const values = (node: Value): string => {
  if (node.enum !== undefined) return node.enum.map((token) => `"${token}"`).join(" | ");
  if (node.oneOf !== undefined) return node.oneOf.map(values).join(" | ");
  if (node.pattern === PIXELS.source) return '"<n>px"';
  if (node.$ref !== undefined) return refValues(node.$ref);
  if (node.type === "integer") return integerValues(node);
  return node.type ?? "string";
};

export const describeComponent = (name: string, node: ComponentNode): ComponentInfo => {
  const shape = node.allOf[1];
  const required = new Set(shape.required);
  const props = Object.entries(shape.properties)
    .filter(([prop]) => prop !== "component")
    .map(([prop, value]) => ({
      name: prop,
      values: values(value),
      description: value.description ?? "",
      required: required.has(prop),
      style: isStyleKey(prop),
    }))
    .toSorted((a, b) => Number(a.style) - Number(b.style));
  return { name, description: shape.description, props };
};

/**
 * Describes every component of the contract, read from the catalog the validator uses.
 * @returns each component with its description and its props (`name`, `values`, `description`, `required`, `style`).
 */
export const describeComponents = (): readonly ComponentInfo[] =>
  Object.entries(z.record(z.string(), componentSchema).parse(contract.toJson()["components"])).map(
    ([name, node]) => describeComponent(name, node),
  );
