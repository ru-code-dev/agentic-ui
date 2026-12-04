import { describe, expect, it } from "vite-plus/test";
import { apisOf, implementationsOf } from "../../../src/contract/modules.ts";
import { COMPONENTS } from "../../../src/components/index.ts";
import { COMPONENT_APIS } from "../../../src/components/schemas.ts";
import { Title } from "../../../src/components/title/component.tsx";
import { TitleApi } from "../../../src/components/title/schema.ts";

const titleComponent = { Title };
const titleSchema = { TitleApi };
const NOISE = {
  count: 5,
  label: "x",
  nothing: null,
  list: [1],
  half: { name: "Half", render: () => null },
};
const LOOKALIKE = { name: "Fake", schema: {} };

describe("a stray export of a component module", () => {
  it("is not taken for a component implementation", () => {
    const real = implementationsOf([titleComponent]);
    expect(real.map((item) => item.name)).toEqual(["Title"]);
    expect(implementationsOf([{ ...titleComponent, ...NOISE, LOOKALIKE }])).toEqual(real);
    expect(implementationsOf([NOISE, { LOOKALIKE }])).toEqual([]);
  });

  it("is not taken for a schema, and a component's own export is not one either", () => {
    const real = apisOf([titleSchema]);
    expect(real.map((item) => item.name)).toEqual(["Title"]);
    expect(apisOf([{ ...titleSchema, ...NOISE }])).toEqual(real);
    expect(apisOf([titleComponent])).toEqual([]);
  });

  it("changes nothing in the real indexes: one implementation and one schema per component", () => {
    expect(COMPONENTS).toHaveLength(6);
    expect(COMPONENT_APIS).toHaveLength(6);
    expect(COMPONENTS.every((item) => item.name !== "Fake")).toBe(true);
  });
});
