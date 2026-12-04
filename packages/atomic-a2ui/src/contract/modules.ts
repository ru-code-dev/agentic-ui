import type { ReactComponentImplementation } from "@a2ui/react/v0_9";
import type { AtomicApi } from "./api.ts";

const hasKeys = (value: unknown, keys: readonly string[]): boolean =>
  typeof value === "object" && value !== null && keys.every((key) => key in value);

const exportsOf = (modules: readonly object[]): unknown[] =>
  modules.flatMap((module) => Object.values(module));

export const implementationsOf = (modules: readonly object[]): ReactComponentImplementation[] =>
  exportsOf(modules).filter((value): value is ReactComponentImplementation =>
    hasKeys(value, ["name", "schema", "render", "view"]),
  );

export const apisOf = (modules: readonly object[]): AtomicApi[] =>
  exportsOf(modules).filter(
    (value): value is AtomicApi =>
      hasKeys(value, ["name", "schema"]) && !hasKeys(value, ["render"]),
  );
