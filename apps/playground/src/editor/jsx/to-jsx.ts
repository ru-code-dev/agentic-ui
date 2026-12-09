import { attribute, bindingExpression, textChild, type Scope } from "./expressions.ts";
import { element, mapNode, printJsx, type JsxChild, type JsxNode } from "./nodes.ts";

type Component = Readonly<Record<string, unknown>> & {
  readonly id: string;
  readonly component: string;
};

/** Components of every surface after all updateComponents messages, keyed by id. */
function collectSurfaces(messages: readonly unknown[]): Map<string, Map<string, Component>> {
  const surfaces = new Map<string, Map<string, Component>>();
  for (const message of messages) {
    const update = (
      message as { updateComponents?: { surfaceId: string; components: Component[] } }
    ).updateComponents;
    if (update === undefined || !Array.isArray(update.components)) continue;
    const components = surfaces.get(update.surfaceId) ?? new Map<string, Component>();
    for (const component of update.components) components.set(component.id, component);
    surfaces.set(update.surfaceId, components);
  }
  return surfaces;
}

const isTemplate = (value: unknown): value is { componentId: string; path: string } =>
  typeof value === "object" && value !== null && "componentId" in value && "path" in value;

function surfaceTree(components: ReadonlyMap<string, Component>): JsxNode {
  const visiting = new Set<string>();
  const children = (value: unknown, scope: Scope): JsxChild[] => {
    if (Array.isArray(value)) return value.map((id) => render(String(id), scope));
    if (isTemplate(value)) {
      const item = scope.item === undefined ? "item" : `${scope.item}Child`;
      return [
        mapNode(bindingExpression(value.path, scope), item, render(value.componentId, { item })),
      ];
    }
    return [];
  };
  const render = (id: string, scope: Scope): JsxNode => {
    const component = components.get(id);
    if (component === undefined || visiting.has(id))
      return element(`Missing id=${JSON.stringify(id)}`);
    visiting.add(id);
    const { id: _id, component: name, children: nested, text, ...props } = component;
    const attributes = Object.entries(props).map(([key, value]) => attribute(key, value, scope));
    const content = text === undefined ? children(nested, scope) : [textChild(text, scope)];
    visiting.delete(id);
    return element(name, attributes, content);
  };
  return render("root", { item: undefined });
}

/**
 * The read-only JSX equivalent of A2UI messages (PG-21): each surface's tree of the catalog's components with
 * their schema props, `text` as the element's content, bindings as `data.*` reads, templates as `.map` calls.
 */
export function messagesToJsx(messages: readonly unknown[]): string {
  const blocks = [...collectSurfaces(messages)].map(
    ([surfaceId, components]) =>
      `// Surface "${surfaceId}" — data = its data model\n${printJsx(surfaceTree(components))}`,
  );
  return blocks.length === 0 ? "// No updateComponents message yet" : blocks.join("\n\n");
}
