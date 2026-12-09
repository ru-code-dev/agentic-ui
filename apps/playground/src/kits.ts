import type { KitSettings } from "@agentic-ui/kit-settings";
import { atomicKit } from "atomic-a2ui-playground";

/** The kits the playground can show, the first one by default: one line per kit settings object. */
export const KITS: readonly [KitSettings, ...KitSettings[]] = [atomicKit];
