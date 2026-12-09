import { describe, expect, it } from "vite-plus/test";
import { KITS } from "../../kits.ts";
import { allDemos } from "../../state/kit.ts";
import { messagesToJsx } from "./to-jsx.ts";

const surface = (components: readonly object[]) => [
  { version: "v0.9", createSurface: { surfaceId: "s", catalogId: "urn:any" } },
  { version: "v0.9", updateComponents: { surfaceId: "s", components } },
];

describe("messagesToJsx", () => {
  it("shows each component as itself with its schema props; text becomes the content", () => {
    expect(messagesToJsx(surface([{ id: "root", component: "Title", level: 2, text: "X" }]))).toBe(
      '// Surface "s" — data = its data model\n<Title level={2}>X</Title>',
    );
  });

  it("nests children by id, writes bindings as data reads and objects as expressions", () => {
    const jsx = messagesToJsx(
      surface([
        { id: "root", component: "Flex", gap: 4, maxW: "448px", children: ["name", "ok"] },
        { id: "name", component: "Text", text: { path: "/form/name" }, size: "sm" },
        {
          id: "ok",
          component: "Button",
          label: "Готово",
          action: { event: { name: "form.submit", context: { name: { path: "/form/name" } } } },
        },
      ]),
    );
    expect(jsx).toContain('<Flex gap={4} maxW="448px">');
    expect(jsx).toContain('<Text size="sm">{data.form.name}</Text>');
    expect(jsx).toContain(
      'action={{ event: { name: "form.submit", context: { name: data.form.name } } }}',
    );
    expect(jsx).toContain('label="Готово"');
  });

  it("writes templates as map calls with item-relative bindings and names missing ids", () => {
    const jsx = messagesToJsx(
      surface([
        { id: "root", component: "List", children: { componentId: "row", path: "/users" } },
        { id: "row", component: "Flex", children: ["who", "gone"] },
        { id: "who", component: "Text", text: { path: "name" } },
      ]),
    );
    expect(jsx).toContain("{data.users.map((item) => (");
    expect(jsx).toContain("<Text>{item.name}</Text>");
    expect(jsx).toContain('<Missing id="gone" />');
  });

  it("says so without components and renders every demo of every kit without missing ids", () => {
    expect(messagesToJsx([])).toBe("// No updateComponents message yet");
    for (const kit of KITS)
      for (const demo of allDemos(kit))
        expect(messagesToJsx(demo.messages), `${kit.id}/${demo.id}`).not.toContain("<Missing");
  });
});
