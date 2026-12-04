import type { AtomicApi } from "../contract/api.ts";
import { apisOf } from "../contract/modules.ts";
import * as button from "./button/schema.ts";
import * as caption from "./caption/schema.ts";
import * as flex from "./flex/schema.ts";
import * as grid from "./grid/schema.ts";
import * as text from "./text/schema.ts";
import * as title from "./title/schema.ts";

export const COMPONENT_APIS: readonly AtomicApi[] = apisOf([
  grid,
  flex,
  button,
  title,
  text,
  caption,
]);
