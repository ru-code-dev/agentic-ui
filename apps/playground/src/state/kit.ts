import type { KitDemo, KitSettings } from "@agentic-ui/kit-settings";
import { KITS } from "../kits.ts";

export const kitById = (id: string | undefined): KitSettings =>
  KITS.find((kit) => kit.id === id) ?? KITS[0];

export const allDemos = (kit: KitSettings): readonly KitDemo[] => [
  ...kit.compositionDemos,
  ...kit.componentDemos,
];

export const findDemo = (kit: KitSettings, id: string | undefined): KitDemo | undefined =>
  allDemos(kit).find((demo) => demo.id === id);
