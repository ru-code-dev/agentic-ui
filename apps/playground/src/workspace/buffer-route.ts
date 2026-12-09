import type { KitSettings } from "@agentic-ui/kit-settings";
import { navigate, onPathname } from "../app/router.tsx";
import { SCRATCH_ID } from "../state/buffers.ts";
import { kitById } from "../state/kit.ts";
import { useSession } from "../state/session-store.ts";
import { useWorkspace } from "../state/workspace-store.ts";

/** The Workspace's URLs: `/workspace` (the scratch buffer), `/workspace/examples/<file>`, `/workspace/components/<folder>`. */
export const WORKSPACE = "/workspace";

const PATH = /^\/workspace\/(examples|components)\/([^/]+)$/;

/** The kind of a demo in the kit: a composition (`examples`), a component demo (`components`), or none. */
export function demoKind(kit: KitSettings, id: string): "examples" | "components" | undefined {
  if (kit.compositionDemos.some((demo) => demo.id === id)) return "examples";
  if (kit.componentDemos.some((demo) => demo.id === id)) return "components";
  return undefined;
}

/** The URL of buffer `id` (the scratch buffer or a demo of the kit). */
export function bufferPath(kit: KitSettings, id: string): string {
  const kind = demoKind(kit, id);
  return kind === undefined ? WORKSPACE : `${WORKSPACE}/${kind}/${id}`;
}

/** The URL of the full-screen preview of demo `id`: `/preview/examples/<file>` or `/preview/components/<folder>`. */
export function previewPath(kit: KitSettings, id: string): string | undefined {
  const kind = demoKind(kit, id);
  return kind === undefined ? undefined : `/preview/${kind}/${id}`;
}

/** The buffer a Workspace URL names: `scratch` for `/workspace`, a demo id the kit has; `undefined` for any other path. */
export function bufferAt(kit: KitSettings, pathname: string): string | undefined {
  if (pathname === WORKSPACE) return SCRATCH_ID;
  const match = PATH.exec(pathname);
  if (match === null) return undefined;
  const [, kind, id] = match as unknown as [string, string, string];
  return demoKind(kit, id) === kind ? id : undefined;
}

/** The demo a preview URL names (`/preview/examples/<file>`, `/preview/components/<folder>`), or `undefined`. */
export function previewDemoAt(kit: KitSettings, pathname: string) {
  const match = /^\/preview\/(examples|components)\/([^/]+)$/.exec(pathname);
  if (match === null) return undefined;
  const [, kind, id] = match as unknown as [string, string, string];
  const demos = kind === "examples" ? kit.compositionDemos : kit.componentDemos;
  return demos.find((demo) => demo.id === id);
}

/**
 * Makes buffer `id` the active one in the store (a demo id, or the scratch buffer). Another buffer starts with a
 * clean session (events, errors, data models), so what the panels show always belongs to the buffer in the editor.
 */
export function showBuffer(id: string): void {
  if (useWorkspace.getState().activeId === id) return;
  useSession.getState().clearEvents();
  useSession.getState().clearPreviewErrors();
  useWorkspace.getState().open(id);
}

/** The store follows the URL: a Workspace path makes its buffer the active one (any other path changes nothing). */
export function followPath(pathname: string): void {
  const id = bufferAt(kitById(useWorkspace.getState().kit), pathname);
  if (id !== undefined) showBuffer(id);
}

/** Keeps the active buffer in step with the URL: now, and after every navigation (a click, Back/Forward). */
export function installBufferRoute(pathname: string): () => void {
  followPath(pathname);
  return onPathname(followPath);
}

/** Opens buffer `id` in the Workspace: its URL (the store follows). */
export function openBuffer(id: string): void {
  navigate(bufferPath(kitById(useWorkspace.getState().kit), id));
}
