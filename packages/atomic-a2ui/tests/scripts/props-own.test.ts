import { describe, expect, it } from "vite-plus/test";
import { componentSection } from "../../scripts/prompt.ts";
import { describeComponent } from "../../scripts/props.ts";

describe("describeComponent, an own prop named like a style key", () => {
  it("[ATOMIC-R17] an own prop named like a style key, with the author's own values, is no style prop: documented with its values", () => {
    const own = describeComponent(
      "Stack",
      {
        allOf: [
          { $ref: "https://a2ui.org/specification/v0_9/common_types.json#/$defs/ComponentCommon" },
          {
            description: "A stack.",
            required: ["gap"],
            properties: {
              component: { type: "string" },
              gap: {
                type: "string",
                enum: ["tight", "loose"],
                description: "Space between the items.",
              },
            },
          },
        ],
      },
      {},
    );
    expect(own.props).toEqual([
      {
        name: "gap",
        values: '"tight" | "loose"',
        description: "Space between the items.",
        required: true,
        style: false,
      },
    ]);
    expect(componentSection(own)).toBe(
      '### Stack — A stack.\n- `gap` (required): "tight" | "loose" — Space between the items.',
    );
  });
});

const style = (name: string, values: string, description: string) => ({
  name,
  values,
  description,
  required: false,
  style: true,
});

describe("componentSection, a single style prop", () => {
  it("[ATOMIC-R17] a single style prop no group lists carries its values on the style line (the Groups section never names it)", () => {
    const section = componentSection({
      name: "Strip",
      description: "A strip.",
      groups: ["margin"],
      props: [
        style("w", 'integer | "<n>px"', "Width."),
        style("rowGap", 'integer | "<n>px" | "<n>%"', "Gap between rows."),
      ],
    });
    expect(section.split("\n").at(-1)).toBe(
      '- style: margin + `w` + `rowGap` (integer | "<n>px" | "<n>%" — gap between rows)',
    );
  });
});

describe("componentSection, a required style prop", () => {
  it("[ATOMIC-R17] a style prop the schema requires keeps its own line with the required mark, never only a name on the style line", () => {
    const section = componentSection({
      name: "Spacer",
      description: "Empty space.",
      groups: ["margin"],
      props: [{ ...style("h", 'integer | "<n>px"', "Height."), required: true }],
    });
    expect(section.split("\n")).toEqual([
      "### Spacer — Empty space.",
      '- `h` (required): integer | "<n>px" — Height.',
      "- style: margin",
    ]);
  });
});
