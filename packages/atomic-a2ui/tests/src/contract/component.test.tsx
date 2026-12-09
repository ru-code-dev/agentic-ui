import type { FC, ReactNode } from "react";
import { screen } from "@testing-library/react";
import { ChildListSchema, type ResolvedChildRef } from "@a2ui/web_core/v0_9";
import { describe, expect, expectTypeOf, it } from "vite-plus/test";
import { z } from "zod";
import { schema } from "../../../src/contract/api.ts";
import type { ComponentProps } from "../../../src/contract/component.tsx";
import type box from "../../components/box/schema.ts";
import type label from "../../components/label/schema.ts";
import type press from "../../components/press/schema.ts";
import { components, create, data, renderData, surface } from "../../support/render.tsx";

type Length = number | `${number}px` | `${number}%`;
type MarginLength = Length | "auto";
type Size = MarginLength | "fit-content" | "min-content" | "max-content";
type MaxSize = Size | "none";
type Radius = "none" | "sm" | "md" | "lg" | "xl" | "full" | `${number}px`;
type Shadow = "none" | "sm" | "md" | "lg" | "xl";
type FontSize = "xxs" | "xs" | "sm" | "md" | "lg" | "xl" | "xxl";

type Flat<T> = { [K in keyof T]: T[K] } & {};

type Margin = {
  m?: MarginLength | undefined;
  mx?: MarginLength | undefined;
  my?: MarginLength | undefined;
  mt?: MarginLength | undefined;
  mb?: MarginLength | undefined;
  ml?: MarginLength | undefined;
  mr?: MarginLength | undefined;
};

type Layout = Margin & {
  p?: Length | undefined;
  px?: Length | undefined;
  py?: Length | undefined;
  pt?: Length | undefined;
  pb?: Length | undefined;
  pl?: Length | undefined;
  pr?: Length | undefined;
  gap?: Length | undefined;
  w?: Size | undefined;
  h?: Size | undefined;
  minW?: Size | undefined;
  minH?: Size | undefined;
  maxW?: MaxSize | undefined;
  maxH?: MaxSize | undefined;
  borderRadius?: Radius | undefined;
  shadow?: Shadow | undefined;
};

type Textual = Flat<Margin & { text: string; size?: FontSize | undefined }>;

const Leaf: FC<ComponentProps<typeof label>> = ({ text }) => <p>{text}</p>;
const Container: FC<ComponentProps<typeof box>> = ({ children }) => <div>{children}</div>;

const table = schema(
  {
    columns: z.array(z.string()),
    header: ChildListSchema.describe("REF:#/$defs/ChildList|Header cells.").optional(),
  },
  "A test-only table.",
);
const Table: FC<ComponentProps<typeof table>> = ({ columns }) => (
  <tr>
    {columns.map((column) => (
      <th key={column}>{column}</th>
    ))}
  </tr>
);

const card = schema(
  {
    meta: z.record(z.string()),
    counts: z.record(z.number()).optional(),
    extra: z.object({ title: z.string() }).passthrough(),
  },
  "A test-only card with a record of details.",
);
const Card: FC<ComponentProps<typeof card>> = ({ meta, counts }) => (
  <dl>
    {Object.entries(meta).map(([key, value]) => (
      <dt key={key}>{`${key}: ${value.toUpperCase()}`}</dt>
    ))}
    {Object.entries(counts ?? {}).map(([key, value]) => (
      <dd key={key}>{value.toFixed(0)}</dd>
    ))}
  </dl>
);

describe("ComponentProps is the plain schema shape (no binder setters, width keeps its tokens)", () => {
  it("a container: its schema's child list becomes React children, an integer stays a number", () => {
    expectTypeOf<ComponentProps<typeof box>>().toEqualTypeOf<
      Flat<
        Layout & {
          children?: ReactNode;
          direction?: "row" | "column" | undefined;
          columns?: number | undefined;
        }
      >
    >();
  });
  it("an action: a function with no argument; a width keeps its step, pixel, percent and keyword forms", () => {
    expectTypeOf<ComponentProps<typeof press>>().toEqualTypeOf<
      Flat<
        Margin & {
          label: string;
          tone?: "plain" | "loud" | undefined;
          size?: FontSize | undefined;
          action?: (() => Promise<void>) | undefined;
          w?: Size | undefined;
        }
      >
    >();
  });
  it("a dynamic string: a plain string, resolved by the binder", () => {
    expectTypeOf<ComponentProps<typeof label>>().toEqualTypeOf<Textual>();
  });

  it("a plain list of strings is a string[], a ChildList under another name is the resolved child refs (ATOMIC-R15 m3)", () => {
    expectTypeOf<ComponentProps<typeof table>>().toEqualTypeOf<
      Flat<{ columns: string[]; header?: (string | ResolvedChildRef)[] | undefined }>
    >();
    expectTypeOf(<Table columns={["a"]} />).toBeObject();
  });

  it("a z.record() prop is the record the Zod infers, a passthrough object keeps its index (ATOMIC-R16, R15 m3)", () => {
    expectTypeOf<ComponentProps<typeof card>>().toEqualTypeOf<
      Flat<{
        meta: Record<string, string>;
        counts?: Record<string, number> | undefined;
        extra: { title: string } & { [k: string]: unknown };
      }>
    >();
    expectTypeOf(<Card meta={{ a: "x" }} extra={{ title: "t", any: 1 }} />).toBeObject();
  });

  it("children exist only for a schema that declares them: a leaf given children is a type error, a container takes them", () => {
    expectTypeOf<ComponentProps<typeof box>>().toHaveProperty("children");
    expectTypeOf<ComponentProps<typeof label>>().not.toHaveProperty("children");
    expectTypeOf<ComponentProps<typeof press>>().not.toHaveProperty("children");
    expectTypeOf(<Container>inside</Container>).toBeObject();
    // @ts-expect-error a leaf's schema declares no children: none can be passed to it
    expectTypeOf(<Leaf text="x">inside</Leaf>).toBeObject();
  });
});

describe("component helper", () => {
  it("renders a leaf component with no children", () => {
    renderData(surface("s", [{ id: "root", component: "Label", text: "Solo" }]));
    expect(screen.getByText("Solo")).toBeTruthy();
  });

  it("renders static id children in order", () => {
    renderData(
      surface("s", [
        { id: "root", component: "Box", children: ["a", "b"] },
        { id: "a", component: "Label", text: "First" },
        { id: "b", component: "Label", text: "Second" },
      ]),
    );
    expect(screen.getByText("First")).toBeTruthy();
    expect(screen.getByText("Second")).toBeTruthy();
  });

  it("renders a data-model template as one instance per row", () => {
    renderData([
      create("s"),
      data("s", "/rows", [{ label: "Row A" }, { label: "Row B" }]),
      components("s", [
        { id: "root", component: "Box", children: { componentId: "cell", path: "/rows" } },
        { id: "cell", component: "Label", text: { path: "label" } },
      ]),
    ]);
    expect(screen.getByText("Row A")).toBeTruthy();
    expect(screen.getByText("Row B")).toBeTruthy();
  });
});
