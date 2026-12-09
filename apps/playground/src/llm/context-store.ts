import type { KitContextSelection, KitSettings } from "@agentic-ui/kit-settings";
import { create } from "zustand";
import type { Output } from "./final-output.ts";

interface ContextState {
  /** The selection of each kit that left the defaults; kept while the page is closed, gone with a reload. */
  readonly selections: Readonly<Record<string, KitContextSelection>>;
  readonly output: Output;
  select(kitId: string, selection: KitContextSelection): void;
  setOutput(output: Output): void;
}

const useContextState = create<ContextState>()((set) => ({
  selections: {},
  output: "prompt",
  select: (kitId, selection) =>
    set((state) => ({ selections: { ...state.selections, [kitId]: selection } })),
  setOutput: (output) => set({ output }),
}));

/** What the LLM context page has selected for `kit` (the kit's defaults until the user changes it), and how to change it. */
export function useContextSelection(kit: KitSettings) {
  const selection = useContextState((state) => state.selections[kit.id]) ?? kit.context.defaults;
  const select = useContextState((state) => state.select);
  return {
    selection,
    change: (patch: Partial<KitContextSelection>) => select(kit.id, { ...selection, ...patch }),
    reset: () => select(kit.id, kit.context.defaults),
  };
}

/** The output the page shows: the prompt, catalog.json or both. */
export function useOutput() {
  return [
    useContextState((state) => state.output),
    useContextState((state) => state.setOutput),
  ] as const;
}
