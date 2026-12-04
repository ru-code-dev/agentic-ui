import type { KitLayout, KitSettings } from "@agentic-ui/kit-settings";
import { useKit } from "../state/use-kit.ts";
import { plainLayout } from "./plain-layout.tsx";

const resolved = new WeakMap<KitSettings, Required<KitLayout>>();

/** The kit's layout files, each piece falling back to the plain one; the same components for the same kit. */
export function layoutOf(kit: KitSettings): Required<KitLayout> {
  const known = resolved.get(kit);
  if (known !== undefined) return known;
  const plain = plainLayout(kit);
  const layout = {
    PreviewPage: kit.layout?.PreviewPage ?? plain.PreviewPage,
    ChatContainer: kit.layout?.ChatContainer ?? plain.ChatContainer,
    Bubble: kit.layout?.Bubble ?? plain.Bubble,
  };
  resolved.set(kit, layout);
  return layout;
}

/** The layout pieces of the kit the playground shows now. */
export const useLayout = (): Required<KitLayout> => layoutOf(useKit());
