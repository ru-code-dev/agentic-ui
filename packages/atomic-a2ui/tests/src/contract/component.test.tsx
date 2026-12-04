import type { ReactNode } from "react";
import { screen } from "@testing-library/react";
import { describe, expect, expectTypeOf, it } from "vite-plus/test";
import { component, defined, type ComponentProps } from "../../../src/contract/component.tsx";
import type { ButtonApi } from "../../../src/components/button/schema.ts";
import type { CaptionApi } from "../../../src/components/caption/schema.ts";
import type { FlexApi } from "../../../src/components/flex/schema.ts";
import type { GridApi } from "../../../src/components/grid/schema.ts";
import type { TextApi } from "../../../src/components/text/schema.ts";
import type { TitleApi } from "../../../src/components/title/schema.ts";
import { components, create, data, renderData, surface } from "../../support/render.tsx";

type Space = "0" | "1" | "2" | "3" | "4" | "5" | "6" | "8" | "10" | "12" | "16";
type Radius = "none" | "sm" | "md" | "lg" | "xl" | "2xl" | "full";
type Width = "auto" | "full" | "xs" | "sm" | "md" | "lg" | "xl" | `${number}px`;
type Size = "xxs" | "xs" | "sm" | "md" | "lg" | "xl" | "xxl";

type Flat<T> = { [K in keyof T]: T[K] } & {};

type Margin = {
  m?: Space | undefined;
  mx?: Space | undefined;
  my?: Space | undefined;
  mt?: Space | undefined;
  mb?: Space | undefined;
  ml?: Space | undefined;
  mr?: Space | undefined;
};

type Layout = Margin & {
  p?: Space | undefined;
  px?: Space | undefined;
  py?: Space | undefined;
  pt?: Space | undefined;
  pb?: Space | undefined;
  pl?: Space | undefined;
  pr?: Space | undefined;
  gap?: Space | undefined;
  borderRadius?: Radius | undefined;
  w?: Width | undefined;
  maxW?: Width | undefined;
  minW?: Width | undefined;
};

type Textual = Flat<Margin & { children?: ReactNode; text: string; size?: Size | undefined }>;

describe("ComponentProps is the plain schema shape (no binder setters, width keeps its tokens)", () => {
  it("Grid", () => {
    expectTypeOf<ComponentProps<typeof GridApi>>().toEqualTypeOf<
      Flat<Layout & { children?: ReactNode; columns?: number | undefined }>
    >();
  });
  it("Flex", () => {
    expectTypeOf<ComponentProps<typeof FlexApi>>().toEqualTypeOf<
      Flat<
        Layout & {
          children?: ReactNode;
          direction?: "row" | "column" | undefined;
          align?: "start" | "center" | "end" | "stretch" | undefined;
          justify?: "start" | "center" | "end" | "space-between" | "space-around" | undefined;
        }
      >
    >();
  });
  it("Button", () => {
    expectTypeOf<ComponentProps<typeof ButtonApi>>().toEqualTypeOf<
      Flat<
        Margin & {
          children?: ReactNode;
          label: string;
          color?: "primary" | "secondary" | "danger" | undefined;
          size?: Size | undefined;
          action?: (() => Promise<void>) | undefined;
          w?: Width | undefined;
        }
      >
    >();
  });
  it("Title", () => {
    expectTypeOf<ComponentProps<typeof TitleApi>>().toEqualTypeOf<Textual>();
  });
  it("Text", () => {
    expectTypeOf<ComponentProps<typeof TextApi>>().toEqualTypeOf<Textual>();
  });
  it("Caption", () => {
    expectTypeOf<ComponentProps<typeof CaptionApi>>().toEqualTypeOf<Textual>();
  });
});

describe("component helper", () => {
  it("exposes a usable component() over the catalog", () => {
    expectTypeOf(component).toBeFunction();
  });

  it("defined drops undefined entries", () => {
    expect(defined({ a: 1, b: undefined, c: "x" })).toEqual({ a: 1, c: "x" });
  });

  it("renders a leaf component with no children", () => {
    renderData(surface("s", [{ id: "root", component: "Title", text: "Solo" }]));
    expect(screen.getByText("Solo")).toBeTruthy();
  });

  it("renders static id children in order", () => {
    renderData(
      surface("s", [
        { id: "root", component: "Flex", children: ["a", "b"] },
        { id: "a", component: "Text", text: "First" },
        { id: "b", component: "Text", text: "Second" },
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
        { id: "root", component: "Grid", children: { componentId: "cell", path: "/rows" } },
        { id: "cell", component: "Text", text: { path: "label" } },
      ]),
    ]);
    expect(screen.getByText("Row A")).toBeTruthy();
    expect(screen.getByText("Row B")).toBeTruthy();
  });
});
