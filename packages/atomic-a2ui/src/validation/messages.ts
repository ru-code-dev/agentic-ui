const CREATE_OPS = ["createSurface"] as const;
const UPDATE_OPS = ["updateComponents", "updateDataModel"] as const;
const DELETE_OPS = ["deleteSurface"] as const;

type SurfaceOp = (typeof CREATE_OPS | typeof UPDATE_OPS | typeof DELETE_OPS)[number];

const hasKey = <Key extends string>(value: unknown, key: Key): value is Record<Key, unknown> =>
  typeof value === "object" && value !== null && key in value;

const surfaceIdOf = (message: unknown, op: SurfaceOp): string | undefined => {
  if (!hasKey(message, op)) return undefined;
  const body = message[op];
  if (!hasKey(body, "surfaceId")) return undefined;
  return typeof body.surfaceId === "string" ? body.surfaceId : undefined;
};

const collect = (messages: readonly unknown[], ops: readonly SurfaceOp[]): string[] =>
  messages.flatMap((message) =>
    ops.flatMap((op) => {
      const id = surfaceIdOf(message, op);
      return id === undefined ? [] : [id];
    }),
  );

/**
 * The ids of the surfaces the messages create.
 * @param messages - A2UI messages; entries that are not messages are ignored.
 * @returns the `surfaceId` of each `createSurface`, in order.
 */
export const createdSurfaceIds = (messages: readonly unknown[]): string[] =>
  collect(messages, CREATE_OPS);

/**
 * The ids of the surfaces the messages update (`updateComponents`, `updateDataModel`).
 * @param messages - A2UI messages; entries that are not messages are ignored.
 * @returns the `surfaceId` of each update, in order; one that nothing created is rejected by `validate`.
 */
export const updatedSurfaceIds = (messages: readonly unknown[]): string[] =>
  collect(messages, UPDATE_OPS);

const ALL_OPS = [...CREATE_OPS, ...UPDATE_OPS, ...DELETE_OPS];

export const namedSurfaceIds = (messages: readonly unknown[]): string[] =>
  collect(messages, ALL_OPS);

export const namesSurface = (message: unknown, ids: ReadonlySet<string>): boolean =>
  ALL_OPS.some((op) => {
    const id = surfaceIdOf(message, op);
    return id !== undefined && ids.has(id);
  });

export const keyOf = (payload: unknown): string => {
  try {
    return JSON.stringify(payload) ?? String(payload);
  } catch (error) {
    return `\0${String(error)}`;
  }
};

const FORBIDDEN = new Set(["__proto__", "constructor", "prototype"]);
const PATH_KEYS = ["path", "@path"];

const forbiddenIn = (path: string): string | undefined =>
  path.split("/").find((segment) => FORBIDDEN.has(segment));

export const forbiddenPaths = (value: unknown): string[] => {
  const errors: string[] = [];
  const stack = [value];
  while (stack.length > 0) {
    const next = stack.pop();
    if (typeof next !== "object" || next === null) continue;
    for (const child of Object.values(next).toReversed()) stack.push(child);
    if (Array.isArray(next)) continue;
    for (const key of PATH_KEYS) {
      const path: unknown = (next as Record<string, unknown>)[key];
      const segment = typeof path === "string" ? forbiddenIn(path) : undefined;
      if (segment !== undefined)
        errors.push(`Forbidden path segment '${segment}' in path '${path as string}'.`);
    }
  }
  return errors;
};

const hasOwnProto = (value: object): boolean =>
  !Array.isArray(value) && Object.hasOwn(value, "__proto__");

export const forbiddenKeys = (value: unknown): string[] => {
  const stack = [value];
  while (stack.length > 0) {
    const next = stack.pop();
    if (typeof next !== "object" || next === null) continue;
    if (hasOwnProto(next))
      return ["Forbidden key '__proto__': JavaScript drops it or reads it as the prototype."];
    for (const child of Object.values(next)) stack.push(child);
  }
  return [];
};

const componentLists = (messages: readonly unknown[]): unknown[] =>
  messages.flatMap((message) => {
    if (!hasKey(message, "updateComponents")) return [];
    const body = message.updateComponents;
    return hasKey(body, "components") && Array.isArray(body.components) ? body.components : [];
  });

export const badComponentTypes = (messages: readonly unknown[]): string[] =>
  componentLists(messages).flatMap((entry) =>
    hasKey(entry, "component") && typeof entry.component !== "string"
      ? [
          `A component entry has a 'component' of type ${typeof entry.component}: it must be a string.`,
        ]
      : [],
  );
