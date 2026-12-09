/** One component of the catalog the messages use: its type name and its schema from catalog.json. */
export interface UsedComponent {
  readonly name: string;
  readonly schema: unknown;
}

/**
 * The catalog components the messages use, each once, in order of first use. A type the catalog does not
 * define is left out (the Errors panel reports it).
 */
export function usedComponents(
  messages: readonly unknown[],
  catalogComponents: Readonly<Record<string, unknown>>,
): UsedComponent[] {
  const used = new Map<string, UsedComponent>();
  for (const message of messages) {
    const list = (message as { updateComponents?: { components?: unknown } } | null)
      ?.updateComponents?.components;
    if (!Array.isArray(list)) continue;
    for (const entry of list) {
      const name = (entry as { component?: unknown } | null)?.component;
      if (typeof name !== "string" || used.has(name) || !Object.hasOwn(catalogComponents, name))
        continue;
      used.set(name, { name, schema: catalogComponents[name] });
    }
  }
  return [...used.values()];
}
