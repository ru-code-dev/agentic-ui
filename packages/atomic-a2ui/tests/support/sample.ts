import { z } from "zod";
import type { AtomicSchema } from "../../src/contract/api.ts";

type Def = { readonly typeName: z.ZodFirstPartyTypeKind } & Record<string, unknown>;

const defOf = (schema: z.ZodTypeAny): Def => schema._def as Def;

const smallest = (def: Def): number => {
  const checks = (def["checks"] ?? []) as readonly { kind: string; value?: number }[];
  const min = checks.find((check) => check.kind === "min")?.value;
  return min ?? 0;
};

/**
 * A value `schema` accepts, from its structure alone: the name for a string, the smallest number, the first token of
 * an enum or the first option of a union, an empty list, an object of its required fields; `undefined` when no rule
 * here fits (the author's `sample.json` then says what a valid instance needs).
 */
export function sampleOf(schema: z.ZodTypeAny, name: string): unknown {
  const def = defOf(schema);
  const { ZodFirstPartyTypeKind: Kind } = z;
  switch (def.typeName) {
    case Kind.ZodString:
      return name;
    case Kind.ZodNumber:
      return smallest(def);
    case Kind.ZodBoolean:
      return false;
    case Kind.ZodNull:
      return null;
    case Kind.ZodLiteral:
      return def["value"];
    case Kind.ZodEnum:
      return (def["values"] as readonly string[])[0];
    case Kind.ZodNativeEnum:
      return Object.values(def["values"] as Record<string, unknown>)[0];
    case Kind.ZodArray:
      return [];
    case Kind.ZodRecord:
      return {};
    case Kind.ZodTuple:
      return (def["items"] as readonly z.ZodTypeAny[]).map((item, i) =>
        sampleOf(item, `${name}${i}`),
      );
    case Kind.ZodObject:
      return requiredOf(schema as z.AnyZodObject);
    case Kind.ZodUnion:
    case Kind.ZodDiscriminatedUnion:
      return sampleOf((def["options"] as readonly z.ZodTypeAny[])[0]!, name);
    case Kind.ZodOptional:
    case Kind.ZodNullable:
    case Kind.ZodDefault:
      return sampleOf(def["innerType"] as z.ZodTypeAny, name);
    case Kind.ZodEffects:
      return sampleOf(def["schema"] as z.ZodTypeAny, name);
    case Kind.ZodBranded:
      return sampleOf(def["type"] as z.ZodTypeAny, name);
    case Kind.ZodLazy:
      return sampleOf((def["getter"] as () => z.ZodTypeAny)(), name);
    default:
      return undefined;
  }
}

const requiredOf = (schema: z.AnyZodObject): Record<string, unknown> =>
  Object.fromEntries(
    Object.entries(schema.shape as z.ZodRawShape)
      .filter(([, prop]) => !prop.isOptional())
      .map(([name, prop]) => [name, sampleOf(prop, name)]),
  );

/** The smallest instance of a component: its required props only, each sampled from its schema. */
export const minimalInstance = (schema: AtomicSchema): Record<string, unknown> =>
  requiredOf(schema);

/** The tokens of an enum prop (optional or not), or `undefined` when the prop is absent or no enum. */
export function enumOptions(schema: z.ZodTypeAny | undefined): readonly string[] | undefined {
  if (schema === undefined) return undefined;
  const def = defOf(schema);
  const { ZodFirstPartyTypeKind: Kind } = z;
  if (def.typeName === Kind.ZodEnum) return def["values"] as readonly string[];
  if (
    def.typeName === Kind.ZodOptional ||
    def.typeName === Kind.ZodNullable ||
    def.typeName === Kind.ZodDefault
  )
    return enumOptions(def["innerType"] as z.ZodTypeAny);
  if (def.typeName === Kind.ZodEffects) return enumOptions(def["schema"] as z.ZodTypeAny);
  return undefined;
}
