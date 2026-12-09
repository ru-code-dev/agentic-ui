export const bind = (path: string) => ({ path });
export const literal = (name: string) => ({ event: { name, context: { k: "v" } } });

/**
 * A small composition of the complex kind: a model four levels deep with a list of three rows, a template over
 * it, ten bindings, a bound action (and a literal one), on one surface.
 */
export const surface = {
  surfaceId: "s",
  components: [
    { id: "root", component: "Flex", children: ["title", "rows", "refresh"] },
    { id: "title", component: "Title", text: bind("/order/customer/name") },
    { id: "rows", component: "Flex", children: { componentId: "row", path: "/order/items" } },
    { id: "row", component: "Flex", children: ["name", "qty", "remove"] },
    { id: "name", component: "Text", text: bind("name") },
    { id: "qty", component: "Caption", text: bind("qty") },
    {
      id: "remove",
      component: "Button",
      label: "Remove",
      action: {
        event: { name: "remove", context: { sku: bind("sku"), order: bind("/order/id") } },
      },
    },
    {
      id: "refresh",
      component: "Button",
      label: "Refresh",
      action: { event: { name: "refresh", context: { order: "o-1", note: bind("/order/id") } } },
    },
    { id: "total", component: "Text", text: bind("/order/total") },
    { id: "unused", component: "Text", text: bind("/order/customer/city") },
  ],
};
export const model = {
  order: {
    id: "o-1",
    total: "30",
    customer: { name: "Ann", city: "Oslo" },
    items: [
      { name: "Tea", qty: 1, sku: "t" },
      { name: "Mug", qty: 2, sku: "m" },
      { name: "Jar", qty: 3, sku: "j" },
    ],
  },
};
export const messages = [
  { createSurface: { surfaceId: "s", catalogId: "c" } },
  { updateComponents: surface },
  { updateDataModel: { surfaceId: "s", path: "/", value: model } },
];

export const without = (predicate: (instance: { id: string }) => boolean) => [
  messages[0],
  { updateComponents: { ...surface, components: surface.components.filter((c) => !predicate(c)) } },
  messages[2],
];
