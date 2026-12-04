import { describe, expect, it } from "vite-plus/test";
import { componentSection } from "../../scripts/prompt.ts";
import { type ComponentNode, describeComponent, describeComponents } from "../../scripts/props.ts";

const fixture: ComponentNode = {
  allOf: [
    {},
    {
      description: "A fixture with one prop of every kind.",
      required: ["title"],
      properties: {
        component: { type: "string" },
        w: {
          oneOf: [{ type: "string", enum: ["auto", "full"] }, { pattern: "^\\d+px$" }],
          description: "width",
        },
        title: { description: "free text" },
        note: {},
        visible: { type: "boolean", description: "show it" },
        opacity: { type: "number", description: "alpha" },
        tags: { type: "array", description: "tag list" },
        count: { type: "integer", minimum: 1, maximum: 5, description: "how many" },
        offset: { type: "integer", description: "any whole number" },
        tone: { type: "string", enum: ["calm", "loud"], description: "mood" },
        content: { $ref: "common_types.json#/$defs/DynamicString", description: "text" },
        children: { $ref: "catalog.json#/$defs/ChildList", description: "child ids" },
        action: { $ref: "catalog.json#/$defs/Action", description: "what happens" },
      },
    },
  ],
};

const info = describeComponent("Fixture", fixture);
const valuesOf = (name: string) => info.props.find((prop) => prop.name === name)?.values;

describe("describeComponent", () => {
  it("names the component and drops the discriminator prop", () => {
    expect(info.name).toBe("Fixture");
    expect(info.description).toBe("A fixture with one prop of every kind.");
    expect(info.props.map((prop) => prop.name)).not.toContain("component");
  });

  it("describes boolean, number and array props by their own type, not as text", () => {
    expect(valuesOf("visible")).toBe("boolean");
    expect(valuesOf("opacity")).toBe("number");
    expect(valuesOf("tags")).toBe("array");
  });

  it("describes a prop with no type as text, and one with no description as empty", () => {
    expect(valuesOf("title")).toBe("string");
    expect(info.props.find((prop) => prop.name === "note")?.description).toBe("");
  });

  it("describes an integer with its range, or without one", () => {
    expect(valuesOf("count")).toBe("integer 1–5");
    expect(valuesOf("offset")).toBe("integer");
  });

  it("lists enum tokens", () => {
    expect(valuesOf("tone")).toBe('"calm" | "loud"');
  });

  it("describes references by what they accept", () => {
    expect(valuesOf("content")).toBe('text, or a binding { "path": "/..." }');
    expect(valuesOf("children")).toBe("child ids (array) or one template { componentId, path }");
    expect(valuesOf("action")).toBe('action event { "event": { "name", "context" } }');
  });

  it("describes a union of tokens and pixel values", () => {
    expect(valuesOf("w")).toBe('"auto" | "full" | "<n>px"');
  });

  it("lists style props after the component's own props", () => {
    expect(info.props.at(-1)?.name).toBe("w");
    expect(info.props.at(0)?.name).toBe("title");
  });

  it("marks required props and style props", () => {
    const flags = (name: string) => info.props.find((prop) => prop.name === name);
    expect(flags("title")?.required).toBe(true);
    expect(flags("visible")?.required).toBe(false);
    expect(flags("w")?.style).toBe(true);
    expect(flags("visible")?.style).toBe(false);
  });
});

describe("describeComponents", () => {
  it("reads every product component from the generated catalog", () => {
    expect(describeComponents().map((component) => component.name)).toEqual([
      "Grid",
      "Flex",
      "Button",
      "Title",
      "Text",
      "Caption",
    ]);
  });
});

describe("componentSection", () => {
  const section = componentSection(info);

  it("prints one line per prop with its truthful type and the required mark", () => {
    expect(section).toContain("### Fixture — A fixture with one prop of every kind.");
    expect(section).toContain("- `title` (required): string — free text");
    expect(section).toContain("- `visible`: boolean — show it");
    expect(section).toContain("- `opacity`: number — alpha");
    expect(section).toContain("- `tags`: array — tag list");
    expect(section).toContain("- `count`: integer 1–5 — how many");
  });

  it("points style props to the shared section instead of repeating them", () => {
    expect(section).toContain("- style props (see Style props): `w`");
    expect(section).not.toContain("- `w`:");
  });

  it("prints no style-props line for a component without style props", () => {
    const plain = componentSection({ ...info, props: info.props.filter((prop) => !prop.style) });
    expect(plain).not.toContain("style props");
  });
});
