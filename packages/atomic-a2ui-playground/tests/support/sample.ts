import { describeComponents } from "atomic-a2ui/tooling";
import { componentDemos } from "../../src/demos.ts";

interface Instance {
  readonly component: string;
  readonly text?: unknown;
  readonly children?: unknown;
}

interface Update {
  readonly updateComponents?: { readonly components: readonly Instance[] };
}

/** The names of the registered components, in catalog order (the registry, never a list of our own). */
export const registered = (): string[] => describeComponents().map((info) => info.name);

const instances = componentDemos
  .flatMap((demo) => demo.messages as readonly Update[])
  .flatMap((message) => message.updateComponents?.components ?? []);

const shown = (what: string, holds: (instance: Instance) => boolean): string => {
  const found = instances.find(holds);
  if (found === undefined) throw new Error(`no component demo shows ${what}`);
  return found.component;
};

/** A component the demos show with a literal `text`: a leaf that renders its text. */
export const TEXTUAL = shown("a literal text", (instance) => typeof instance.text === "string");

/** A component the demos show with a `children` list: a container. */
export const CONTAINER = shown("a children list", (instance) => Array.isArray(instance.children));
