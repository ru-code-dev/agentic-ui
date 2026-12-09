import { COMPONENT_APIS } from "../components/schemas.generated.ts";

interface Fields {
  readonly kinds: ReadonlyMap<string, string>;
  readonly children: readonly string[];
}

interface Surface {
  readonly componentsModel: {
    readonly entries: Iterable<
      readonly [
        string,
        { readonly type: string; readonly properties: Readonly<Record<string, unknown>> },
      ]
    >;
  };
  readonly dataModel: { get(path: string): unknown };
}

const KINDS: Readonly<Record<string, string>> = {
  DynamicString: "a string",
  DynamicNumber: "a number",
  DynamicBoolean: "a boolean",
};
const MAX_TEMPLATE_ITEMS = 100;
const MAX_VISITS = 5000;
const INDEX = /^(?:0|[1-9][0-9]*)$/;

const refOf = (description: string | undefined): string | undefined =>
  description?.startsWith("REF:#/$defs/") ? description.slice(12).split("|")[0] : undefined;

const FIELDS = new Map<string, Fields>(
  COMPONENT_APIS.map((api) => {
    const kinds = new Map<string, string>();
    const children: string[] = [];
    for (const [prop, schema] of Object.entries(api.schema.shape)) {
      const ref = refOf(schema.description);
      if (ref === "ChildList") children.push(prop);
      else if (ref !== undefined && ref in KINDS) kinds.set(prop, KINDS[ref]!);
    }
    return [api.name, { kinds, children }];
  }),
);

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const isBinding = (value: unknown): value is { readonly path: string } =>
  isRecord(value) && Object.keys(value).join() === "path" && typeof value["path"] === "string";
const isTemplate = (
  value: unknown,
): value is { readonly componentId: string; readonly path: string } =>
  isRecord(value) && typeof value["componentId"] === "string" && typeof value["path"] === "string";
const kindOf = (value: unknown): string | undefined =>
  isRecord(value) ? "an object" : Array.isArray(value) ? "an array" : undefined;
const misfit = (value: unknown, kind: string): string | undefined =>
  kind === KINDS["DynamicString"] && typeof value === "boolean" ? "a boolean" : kindOf(value);

const resolve = (path: string, context: string): string => {
  if (path.startsWith("/")) return path;
  if (path === "" || path === ".") return context;
  return context === "/" ? `/${path}` : `${context}/${path}`;
};

const read = (data: unknown, path: string): unknown => {
  let current = data;
  for (const raw of path.split("/")) {
    if (raw === "") continue;
    const segment = raw.replaceAll("~1", "/").replaceAll("~0", "~");
    if (Array.isArray(current)) {
      if (!INDEX.test(segment) || Number(segment) >= current.length) return undefined;
      current = current[Number(segment)];
    } else if (isRecord(current) && Object.hasOwn(current, segment)) current = current[segment];
    else return undefined;
  }
  return current;
};

const ids = (value: unknown): string[] =>
  typeof value === "string" ? [value] : Array.isArray(value) ? value.flatMap(ids) : [];

export function bindingErrors(surfaceId: string, surface: Surface): string[] {
  const components = new Map(
    [...surface.componentsModel.entries].map(([id, model]) => [id, model] as const),
  );
  const data = surface.dataModel.get("/");
  const errors: string[] = [];
  const reported = new Set<string>();
  const seen = new Set<string>();
  const stack: [string, string][] = [["root", "/"]];
  const report = (id: string, prop: string, text: string) => {
    if (reported.has(`${id}\0${prop}`)) return;
    reported.add(`${id}\0${prop}`);
    errors.push(`messages (surface '${surfaceId}'): Component '${id}' ${text}`);
  };
  for (const [id, model] of components)
    for (const field of FIELDS.get(model.type)!.children) {
      const value = model.properties[field];
      if (isTemplate(value) && (value.path === "" || value.path === "."))
        report(
          id,
          field,
          `repeats a template over the whole data context ('${value.path}'); a template list needs the path of an array in the data model`,
        );
    }
  for (let visits = 0; stack.length > 0 && visits < MAX_VISITS; ) {
    const [id, context] = stack.pop()!;
    const model = components.get(id);
    if (model === undefined || seen.has(`${id}\0${context}`)) continue;
    seen.add(`${id}\0${context}`);
    visits += 1;
    const props = model.properties;
    const fields = FIELDS.get(model.type)!;
    for (const [prop, kind] of fields.kinds) {
      const value = props[prop];
      if (!isBinding(value)) continue;
      const bound = resolve(value.path, context);
      const held = misfit(read(data, bound), kind);
      if (held !== undefined)
        report(
          id,
          prop,
          `binds '${prop}' to '${bound}', which holds ${held}; '${prop}' needs ${kind}: bind it to a field of that value or change the data model`,
        );
    }
    const next: [string, string][] = [];
    for (const field of fields.children) {
      const value = props[field];
      if (!isTemplate(value)) {
        next.push(...ids(value).map((child): [string, string] => [child, context]));
        continue;
      }
      const listPath = resolve(value.path, context);
      const items = read(data, listPath);
      if (Array.isArray(items))
        for (let i = 0; i < Math.min(items.length, MAX_TEMPLATE_ITEMS); i += 1)
          next.push([value.componentId, resolve(String(i), listPath)]);
      else if (items !== undefined && items !== null)
        report(
          id,
          field,
          `repeats a template over '${listPath}', which holds ${kindOf(items) ?? "a single value"}; a template list needs an array there`,
        );
    }
    stack.push(...next.toReversed());
  }
  return errors;
}
