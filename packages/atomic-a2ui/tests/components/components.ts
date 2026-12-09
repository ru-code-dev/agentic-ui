import type { ReactComponentImplementation } from "@a2ui/react/v0_9";
import { component } from "../../src/contract/component.tsx";
import { APIS } from "./schemas.ts";
import boxComponent from "./box/component.tsx";
import labelComponent from "./label/component.tsx";
import pressComponent from "./press/component.tsx";

export const COMPONENTS: readonly ReactComponentImplementation[] = [
  component(APIS.Box, boxComponent),
  component(APIS.Label, labelComponent),
  component(APIS.Press, pressComponent),
];
