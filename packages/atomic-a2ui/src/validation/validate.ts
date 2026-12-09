import { RendererState } from "@a2ui/agent";
import type { A2uiMessage } from "@a2ui/web_core/v0_9";
import { bindingErrors } from "./bindings.ts";
import { contract } from "../contract/catalog.ts";
import {
  badComponentTypes,
  createdSurfaceIds,
  forbiddenKeys,
  forbiddenPaths,
  namedSurfaceIds,
  namesSurface,
  updatedSurfaceIds,
} from "./messages.ts";

/**
 * The verdict of `validate`: the messages as an array when they are valid, else every error as one readable line
 * (an unknown component or property, a broken reference or binding, a surface updated without being created, a
 * forbidden path, key or function call).
 */
export type ValidationResult =
  | { readonly ok: true; readonly messages: A2uiMessage[] }
  | { readonly ok: false; readonly errors: string[] };

export type History = readonly (readonly A2uiMessage[])[];

export const errorLines = (error: unknown): string[] => {
  const text = error instanceof Error ? error.message : String(error);
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
};

export const asMessages = (payload: unknown): A2uiMessage[] =>
  (Array.isArray(payload) ? payload : [payload]) as A2uiMessage[];

const BLANK_SURFACE =
  "surfaceId must not be empty or blank: the renderer cannot address such a surface.";

export const noSurface = (id: string) =>
  `Update for surface '${id}' has no surface to update: it was not created by this data or by an earlier reply held in an A2UIStore.`;

export const replay = (history: History): RendererState => {
  const state = new RendererState([contract]);
  for (const reply of history) state.checkTopology(state.apply(reply));
  return state;
};

export function restore(
  state: RendererState,
  history: History,
  surfaceIds: readonly string[],
): void {
  const ids = new Set(surfaceIds);
  if (ids.size === 0) return;
  state.apply([...ids].map((surfaceId) => ({ version: "v0.9", deleteSurface: { surfaceId } })));
  for (const reply of history) {
    const own = reply.filter((message) => namesSurface(message, ids));
    if (own.length > 0) state.checkTopology(state.apply(own));
  }
}

export function validateIn(state: RendererState, payload: unknown): ValidationResult {
  const messages = asMessages(payload);
  if (namedSurfaceIds(messages).some((id) => id.trim() === ""))
    return { ok: false, errors: [BLANK_SURFACE] };
  const reachable = new Set([...state.surfaceIds, ...createdSurfaceIds(messages)]);
  const missing = updatedSurfaceIds(messages).filter((id) => !reachable.has(id));
  if (missing.length > 0) return { ok: false, errors: missing.map(noSurface) };
  const forbidden = [
    ...forbiddenPaths(messages),
    ...forbiddenKeys(messages),
    ...badComponentTypes(messages),
  ];
  if (forbidden.length > 0) return { ok: false, errors: forbidden };
  try {
    const touched = state.apply(messages);
    state.checkTopology(touched);
    const errors = [...new Set(touched)].flatMap((id) => {
      const surface = state.getSurface(id);
      return surface === undefined ? [] : bindingErrors(id, surface);
    });
    return errors.length === 0 ? { ok: true, messages } : { ok: false, errors };
  } catch (error) {
    return { ok: false, errors: errorLines(error) };
  }
}

export const validateAfter = (history: History, payload: unknown): ValidationResult =>
  validateIn(replay(history), payload);

/**
 * Checks A2UI v0.9 messages against the atomic catalog without rendering anything.
 *
 * `payload` is the `data` of the host's message: one message or an array of messages. Everything in it must be
 * valid on its own, so an update of a surface that the same payload does not create is rejected; use
 * `useA2UIStore().validate` to accept updates of surfaces an earlier reply created. Never throws.
 * @param payload - one A2UI message or an array of messages, as received (any JSON value is accepted and judged).
 * @returns `{ ok: true, messages }` or `{ ok: false, errors }`.
 * @example
 * const result = validate(message.data);
 * if (!result.ok) console.warn(result.errors.join("\n"));
 */
export const validate = (payload: unknown): ValidationResult => validateAfter([], payload);
