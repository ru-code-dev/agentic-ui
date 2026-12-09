import type { KitDemo, KitSettings } from "@agentic-ui/kit-settings";
import { findDemo } from "./kit.ts";

/** The scratch buffer of the Workspace menu item: empty on a fresh load. */
export const SCRATCH_ID = "scratch";

const originals = new WeakMap<KitDemo, string>();

/** What a buffer holds before any edit: the demo's formatted messages, nothing for the scratch buffer. */
export function originalOf(kit: KitSettings, id: string): string {
  const demo = findDemo(kit, id);
  if (demo === undefined) return "";
  let text = originals.get(demo);
  if (text === undefined) {
    text = JSON.stringify(demo.messages, null, 2);
    originals.set(demo, text);
  }
  return text;
}

/** The text of buffer `id` (a buffer nobody opened yet is empty here; `open` fills it with its original). */
export const sourceOf = (buffers: Readonly<Record<string, string>>, id: string): string =>
  buffers[id] ?? "";

/** True when the buffer's text differs from its original. */
export const isEdited = (
  kit: KitSettings,
  buffers: Readonly<Record<string, string>>,
  id: string,
): boolean => {
  const original = originalOf(kit, id);
  return (buffers[id] ?? original) !== original;
};
