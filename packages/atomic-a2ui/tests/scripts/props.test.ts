import { describe, expect, it } from "vite-plus/test";
import { componentSection } from "../../scripts/prompt.ts";
import {
  type ComponentNode,
  type Defs,
  describeComponent,
  describeComponents,
  describeStyles,
  words,
} from "../../scripts/props.ts";
import { COMPONENT_APIS } from "../../src/components/schemas.generated.ts";
import { GROUPS } from "../../src/contract/style.ts";

const defs: Defs = {
  Length: {
    oneOf: [{ type: "integer", minimum: 0 }, { pattern: "^\\d+px$" }, { pattern: "^\\d+%$" }],
    description: "n × 4px",
  },
  MarginLength: { oneOf: [{ $ref: "#/$defs/Length" }, { enum: ["auto"] }], description: "or auto" },
  Margin: {
    type: "object",
    properties: {
      m: { $ref: "#/$defs/MarginLength", description: "Margin on all sides." },
      mt: { $ref: "#/$defs/MarginLength", description: "Top margin." },
    },
  },
  theme: { type: "object", properties: {} },
  anyComponent: { oneOf: [] },
};

const fixture: ComponentNode = {
  allOf: [
    { $ref: "https://a2ui.org/specification/v0_9/common_types.json#/$defs/ComponentCommon" },
    { $ref: "#/$defs/Margin" },
    {
      description: "A fixture with one prop of every kind.",
      required: ["title"],
      properties: {
        component: { type: "string" },
        w: { $ref: "#/$defs/MarginLength", description: "width" },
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

const info = describeComponent("Fixture", fixture, defs);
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

  it("[ATOMIC-R17] expands a prop's reference to a value definition into every form it accepts, nested definitions included", () => {
    expect(valuesOf("w")).toBe('integer | "<n>px" | "<n>%" | "auto"');
    expect(valuesOf("mt")).toBe('integer | "<n>px" | "<n>%" | "auto"');
  });

  it("[ATOMIC-R17] takes the props of a referenced group from $defs, flagged with the group's name, after the own props; the component names its groups", () => {
    expect(info.groups).toEqual(["margin"]);
    expect(info.props.map((prop) => prop.name).slice(-3)).toEqual(["w", "m", "mt"]);
    expect(info.props.find((prop) => prop.name === "m")).toMatchObject({
      name: "m",
      values: 'integer | "<n>px" | "<n>%" | "auto"',
      description: "Margin on all sides.",
      required: false,
      style: true,
      group: "margin",
    });
    expect(info.props.find((prop) => prop.name === "w")?.group).toBeUndefined();
    expect(info.props.at(0)?.name).toBe("title");
    expect(describeComponent("Bare", { allOf: [] }, defs)).toEqual({
      name: "Bare",
      description: "",
      props: [],
      groups: [],
    });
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
  it("reads every registered component from the generated catalog, in the registry's order, with its description", () => {
    expect(COMPONENT_APIS.length).toBeGreaterThan(0);
    expect(describeComponents().map(({ name, description }) => [name, description])).toEqual(
      COMPONENT_APIS.map((api) => [api.name, api.schema.description]),
    );
  });

  it("[ATOMIC-R17] gives every registered component the props of the groups its schema holds, each group listed once", () => {
    for (const info of describeComponents()) {
      const shape = COMPONENT_APIS.find((api) => api.name === info.name)?.schema.shape ?? {};
      const expected = Object.entries(GROUPS)
        .filter(([, keys]) => keys.every((key) => key in shape))
        .map(([name]) => words(name));
      expect(info.groups, info.name).toEqual(expected);
      expect(info.props.map((prop) => prop.name).toSorted(), info.name).toEqual(
        Object.keys(shape).toSorted(),
      );
    }
  });
});

describe("describeStyles", () => {
  it("[ATOMIC-R17] lists each value definition once, nested ones by name, and each group with its props and their value names, from the catalog", () => {
    const { values, groups } = describeStyles();
    expect(values.map((value) => value.name)).toEqual([
      "length",
      "margin length",
      "size",
      "max size",
      "radius",
      "shadow",
    ]);
    expect(values.find((value) => value.name === "size")?.values).toBe(
      'margin length | "fit-content" | "min-content" | "max-content"',
    );
    expect(values.find((value) => value.name === "length")?.values).toBe(
      'integer | "<n>px" | "<n>%"',
    );
    expect(groups.map((group) => group.name)).toEqual(Object.keys(GROUPS).map(words));
    for (const [name, keys] of Object.entries(GROUPS))
      expect(
        groups.find((group) => group.name === words(name))?.props.map((prop) => prop.name),
      ).toEqual([...keys]);
    expect(
      groups.find((group) => group.name === "dimensions")?.props.map((prop) => prop.value),
    ).toEqual(["size", "size", "size", "size", "max size", "max size"]);
  });

  it("reads given $defs the same way, a definition without a description included; theme and the unions are no value definitions", () => {
    const { values, groups } = describeStyles({ ...defs, Shadow: { enum: ["none", "sm"] } });
    expect(values).toEqual([
      { name: "length", values: 'integer | "<n>px" | "<n>%"', description: "n × 4px" },
      { name: "margin length", values: 'length | "auto"', description: "or auto" },
      { name: "shadow", values: '"none" | "sm"', description: "" },
    ]);
    expect(groups.map((group) => group.name)).toEqual(["margin"]);
    expect(groups[0]?.props.map((prop) => [prop.name, prop.value, prop.group])).toEqual([
      ["m", "margin length", "margin"],
      ["mt", "margin length", "margin"],
    ]);
  });

  it("writes a definition's name as words", () => {
    expect(words("MarginLength")).toBe("margin length");
    expect(words("Gap")).toBe("gap");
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

  it("[ATOMIC-R17] names the groups and the single style props on one style line instead of repeating them", () => {
    expect(section.split("\n").at(-1)).toBe("- style: margin + `w`");
    expect(section).not.toContain("- `w`:");
    expect(section).not.toContain("- `m`:");
  });

  it("prints no style line for a component without style props", () => {
    const plain = componentSection({
      ...info,
      groups: [],
      props: info.props.filter((prop) => !prop.style),
    });
    expect(plain).not.toContain("style");
  });
});
