/** A component instance of an `updateComponents` message, as the demos and the Scripted script write them. */
export interface Instance {
  readonly id: string;
  readonly component: string;
  readonly text?: unknown;
  readonly label?: unknown;
  readonly children?: unknown;
  readonly action?: { readonly event: { readonly name: string; readonly context?: unknown } };
}

interface Message {
  readonly updateComponents?: {
    readonly surfaceId: string;
    readonly components: readonly Instance[];
  };
  readonly updateDataModel?: {
    readonly surfaceId: string;
    readonly path: string;
    readonly value: unknown;
  };
}

type Binding = { readonly path: string };
type Entry = Record<string, unknown>;

const isBinding = (value: unknown): value is Binding =>
  typeof value === "object" && value !== null && typeof (value as Binding).path === "string";

const isObject = (value: unknown): value is Entry => typeof value === "object" && value !== null;

const segments = (path: string): string[] => path.split("/").filter((part) => part !== "");

/** The value at `path`: absolute (`/a/b`) in `model`, relative (`a/b`) in `item` (the template's current entry). */
export const resolve = (model: unknown, item: unknown, path: string): unknown =>
  segments(path).reduce<unknown>(
    (value, key) => (isObject(value) ? value[key] : undefined),
    path.startsWith("/") ? model : item,
  );

const assign = (model: unknown, path: string, value: unknown): unknown => {
  const keys = segments(path);
  if (keys.length === 0) return value;
  const root: Entry = isObject(model) ? { ...model } : {};
  let node = root;
  for (const key of keys.slice(0, -1)) {
    const next = node[key];
    node[key] = isObject(next) ? { ...next } : {};
    node = node[key] as Entry;
  }
  node[keys.at(-1) as string] = value;
  return root;
};

/** The data model of `surfaceId` after every `updateDataModel` of `messages`, in order. */
export const modelOf = (messages: readonly unknown[], surfaceId: string): unknown =>
  (messages as Message[])
    .flatMap((message) => message.updateDataModel ?? [])
    .filter((update) => update.surfaceId === surfaceId)
    .reduce<unknown>((model, { path, value }) => assign(model, path, value), undefined);

/** The surfaces `messages` draw components on. */
export const surfacesOf = (messages: readonly unknown[]): string[] => [
  ...new Set(
    (messages as Message[]).flatMap((message) => message.updateComponents?.surfaceId ?? []),
  ),
];

/** The instances of `surfaceId`, the last definition of an id winning, in order of first definition. */
export const instancesOf = (messages: readonly unknown[], surfaceId: string): Instance[] => [
  ...(messages as Message[])
    .flatMap((message) => message.updateComponents ?? [])
    .filter((update) => update.surfaceId === surfaceId)
    .flatMap((update) => update.components)
    .reduce((byId, instance) => byId.set(instance.id, instance), new Map<string, Instance>())
    .values(),
];

/** An instance with the template entries it is drawn for: `undefined` outside a template, one entry per row inside. */
export interface Drawn {
  readonly instance: Instance;
  readonly items: readonly unknown[];
}

/** Every instance reachable from `root`, with the entries of the template lists it is drawn for (DOM order). */
export function drawnOf(messages: readonly unknown[], surfaceId: string): Drawn[] {
  const model = modelOf(messages, surfaceId);
  const byId = new Map(instancesOf(messages, surfaceId).map((instance) => [instance.id, instance]));
  const drawn: Drawn[] = [];
  const visit = (id: string, items: readonly unknown[]): void => {
    const instance = byId.get(id);
    if (instance === undefined) return;
    drawn.push({ instance, items });
    const { children } = instance;
    if (Array.isArray(children)) for (const child of children as string[]) visit(child, items);
    else if (isObject(children) && typeof children["componentId"] === "string") {
      const template = children as { componentId: string; path?: unknown };
      if (typeof template.path !== "string") return;
      const { path } = template;
      visit(
        template.componentId,
        items.flatMap((item) => {
          const list = resolve(model, item, path);
          return Array.isArray(list) ? list : [];
        }),
      );
    }
  };
  visit("root", [undefined]);
  return drawn;
}

const asText = (value: unknown): string[] =>
  typeof value === "string" ? [value] : typeof value === "number" ? [String(value)] : [];

const valueOf = (model: unknown, item: unknown, value: unknown): unknown =>
  isBinding(value) ? resolve(model, item, value.path) : value;

interface Carried {
  readonly model: unknown;
  readonly item: unknown;
  readonly value: unknown;
}

const isText = (value: unknown): boolean =>
  typeof value === "string" || typeof value === "number" || isBinding(value);

const carriedOf = (messages: readonly unknown[]): Carried[] =>
  surfacesOf(messages).flatMap((surfaceId) => {
    const model = modelOf(messages, surfaceId);
    return drawnOf(messages, surfaceId).flatMap(({ instance, items }) =>
      items.flatMap((item) =>
        [instance.text, instance.label].filter(isText).map((value) => ({ model, item, value })),
      ),
    );
  });

/**
 * How many texts the drawn instances of `messages` carry, one per row: a `text`/`label` that is a literal string, a
 * number or a binding (`{ path }`); a boolean, an object or a list under one of those names is not a text.
 */
export const carriedTexts = (messages: readonly unknown[]): number => carriedOf(messages).length;

/**
 * The texts and labels the surfaces of `messages` show: the literal ones and the bound ones, resolved per row; one
 * per carried value (`carriedTexts`) when every binding resolves to a string or a number.
 */
export const shownTexts = (messages: readonly unknown[]): string[] =>
  carriedOf(messages).flatMap(({ model, item, value }) => asText(valueOf(model, item, value)));

/** An action a surface offers: its button's label, the event's name and its context resolved for each row. */
export interface Offered {
  readonly surfaceId: string;
  readonly label: string;
  readonly name: string;
  readonly bound: boolean;
  readonly contexts: readonly Record<string, unknown>[];
}

/** Every action the surfaces of `messages` offer, in DOM order. */
export const actionsOf = (messages: readonly unknown[]): Offered[] =>
  surfacesOf(messages).flatMap((surfaceId) => {
    const model = modelOf(messages, surfaceId);
    return drawnOf(messages, surfaceId).flatMap(({ instance, items }) => {
      const event = instance.action?.event;
      const label = asText(instance.label ?? instance.text)[0];
      if (event === undefined || label === undefined) return [];
      const context = isObject(event.context) ? event.context : {};
      return [
        {
          surfaceId,
          label,
          name: event.name,
          bound: Object.values(context).some(isBinding),
          contexts: items.map((item) =>
            Object.fromEntries(
              Object.entries(context).map(([key, value]) => [key, valueOf(model, item, value)]),
            ),
          ),
        },
      ];
    });
  });

/** The nesting depth of `value`: 0 for a scalar, 1 for an empty or flat object or list, one more per level. */
export const depthOf = (value: unknown): number =>
  typeof value === "object" && value !== null
    ? 1 + Math.max(0, ...Object.values(value).map(depthOf))
    : 0;

/** Every list `value` holds, at any depth, the outer ones first. */
export const listsOf = (value: unknown): unknown[][] =>
  Array.isArray(value)
    ? [value, ...value.flatMap(listsOf)]
    : typeof value === "object" && value !== null
      ? Object.values(value).flatMap(listsOf)
      : [];

/** Every binding path (`{ path }`) `value` holds, at any depth, in document order. */
export const bindingsOf = (value: unknown): string[] =>
  typeof value === "object" && value !== null
    ? Object.entries(value).flatMap(([key, child]) =>
        key === "path" && typeof child === "string" ? [child] : bindingsOf(child),
      )
    : [];

/** Whether some instance of `messages` draws its children through a template (`children: { componentId, path }`). */
export const hasTemplate = (messages: readonly unknown[]): boolean =>
  surfacesOf(messages).some((surfaceId) =>
    instancesOf(messages, surfaceId).some(
      ({ children }) => isObject(children) && typeof children["componentId"] === "string",
    ),
  );

/**
 * A composition with a complex data model: nested objects three levels deep, a list of three or more entries, a
 * template, ten or more bindings, and an action whose context binds to the data.
 */
export const complex = (messages: readonly unknown[]): boolean => {
  const models = surfacesOf(messages).map((surfaceId) => modelOf(messages, surfaceId));
  return (
    models.some((model) => depthOf(model) >= 3) &&
    models.some((model) => listsOf(model).some((list) => list.length >= 3)) &&
    hasTemplate(messages) &&
    bindingsOf(messages).length >= 10 &&
    actionsOf(messages).some((action) => action.bound)
  );
};
