import type { KitSettings } from "@agentic-ui/kit-settings";
import type { CSSProperties } from "react";

/**
 * PG-29: the backdrop behind every kit preview (device frame, catalog cards, detail view) is the
 * kit's own page background, set once on the shell as this CSS variable (`bg-(--kit-page-bg)`).
 */
export const BACKDROP_VAR = "--kit-page-bg";

export const backdropStyleFor = (kit: KitSettings): CSSProperties =>
  ({ [BACKDROP_VAR]: kit.theme.background }) as CSSProperties;
