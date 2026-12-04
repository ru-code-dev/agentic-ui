import type { ReactComponentImplementation } from "@a2ui/react/v0_9";
import { implementationsOf } from "../contract/modules.ts";
import * as button from "./button/component.tsx";
import * as caption from "./caption/component.tsx";
import * as flex from "./flex/component.tsx";
import * as grid from "./grid/component.tsx";
import * as text from "./text/component.tsx";
import * as title from "./title/component.tsx";

export const COMPONENTS: readonly ReactComponentImplementation[] = implementationsOf([
  grid,
  flex,
  button,
  title,
  text,
  caption,
]);
