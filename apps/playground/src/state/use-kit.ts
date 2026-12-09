import type { KitSettings } from "@agentic-ui/kit-settings";
import { kitById } from "./kit.ts";
import { useWorkspace } from "./workspace-store.ts";

/** The kit the playground shows now: every page takes its content from it. */
export const useKit = (): KitSettings => kitById(useWorkspace((state) => state.kit));
