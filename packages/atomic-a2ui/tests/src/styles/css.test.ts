import { render } from "@testing-library/react";
import { createElement } from "react";
import { describe, expect, it } from "vite-plus/test";
import { cssOf } from "../../../src/styles/css.ts";
import { FONT_SIZE, NO_MARGIN, RADIUS, SHADOW } from "../../../src/styles/tokens.ts";

describe("cssOf: the style props as inline CSS", () => {
  it("an integer step is 4px each, pixels and percentages pass through: every prop as its sides, a side prop over the all-sides one", () => {
    expect(
      Object.entries(cssOf({ m: 0, mx: 2, mt: "16px", pb: "25%", p: 1, pl: 3, pr: "5px" })),
    ).toEqual([
      ["paddingTop", "4px"],
      ["paddingRight", "5px"],
      ["paddingBottom", "25%"],
      ["paddingLeft", "12px"],
      ["marginTop", "16px"],
      ["marginRight", "8px"],
      ["marginBottom", "0px"],
      ["marginLeft", "8px"],
    ]);
    expect(cssOf({ pt: 1, py: 6, my: "auto", ml: 10, mr: 12 })).toEqual({
      paddingTop: "4px",
      paddingBottom: "24px",
      marginTop: "auto",
      marginBottom: "auto",
      marginLeft: "40px",
      marginRight: "48px",
    });
  });

  it("gap and the six dimensions map to their CSS properties; keywords pass through", () => {
    expect(
      cssOf({
        gap: 4,
        w: "100%",
        h: "fit-content",
        minW: "240px",
        minH: 10,
        maxW: "none",
        maxH: "max-content",
        label: "x",
      }),
    ).toEqual({
      gap: "16px",
      width: "100%",
      height: "fit-content",
      minWidth: "240px",
      minHeight: "40px",
      maxWidth: "none",
      maxHeight: "max-content",
    });
    expect(cssOf({})).toEqual({});
  });

  it("a radius token goes through the table (exact pixels pass through) and a shadow token through its table", () => {
    expect(cssOf({ borderRadius: "lg", shadow: "md" })).toEqual({
      borderRadius: RADIUS.lg,
      boxShadow: SHADOW.md,
    });
    expect(cssOf({ borderRadius: "full", shadow: "none" })).toEqual({
      borderRadius: "9999px",
      boxShadow: "none",
    });
    expect(cssOf({ borderRadius: "3px" })).toEqual({ borderRadius: "3px" });
  });

  it("a re-render that changes `p` or `m` keeps the sides set next to it (no shorthand beside its sides)", () => {
    const box = (props: Record<string, unknown>) =>
      createElement("div", { "data-testid": "box", style: cssOf(props) });
    const view = render(box({ p: 4, px: 2, m: 2, mx: "auto" }));
    view.rerender(box({ p: 6, px: 2, m: 4, mx: "auto" }));
    const { style } = view.getByTestId("box");
    expect([style.paddingTop, style.paddingLeft, style.paddingRight]).toEqual([
      "24px",
      "8px",
      "8px",
    ]);
    expect([style.marginTop, style.marginLeft, style.marginRight]).toEqual([
      "16px",
      "auto",
      "auto",
    ]);
    const text = (props: Record<string, unknown>) =>
      createElement("p", { "data-testid": "text", style: { ...NO_MARGIN, ...cssOf(props) } });
    const reply = render(text({ mt: 2 }));
    reply.rerender(text({}));
    expect(reply.getByTestId("text").style.marginTop).toBe("0px");
  });

  it("the tables hold pixel values only, no rem", () => {
    for (const table of [RADIUS, FONT_SIZE])
      for (const [token, value] of Object.entries(table))
        expect(value, token).toMatch(/^\d+px$|^0$/);
    for (const value of Object.values(SHADOW)) expect(value).not.toContain("rem");
    expect(FONT_SIZE.md).toBe("16px");
  });
});
