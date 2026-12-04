import { ChakraProvider } from "@chakra-ui/react";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import { A2UISurface } from "../../../src/render/surface.tsx";
import { surface } from "../../support/render.tsx";

const ruleOf = (element: HTMLElement): string => {
  const css = [...document.querySelectorAll("style")].map((style) => style.textContent).join("\n");
  return [...element.classList]
    .map((name) => css.match(new RegExp(`\\.${name}\\{[^}]*\\}`))?.[0] ?? "")
    .join("");
};

describe("[AR5-01] Title, Text and Caption under a host without Chakra's CSS reset", () => {
  it.each([
    ["Title", "T"],
    ["Text", "B"],
    ["Caption", "C"],
  ])("%s clears the browser's default margin; a margin prop still wins", (component, text) => {
    render(
      <ChakraProvider resetCSS={false}>
        <A2UISurface data={surface("a", [{ id: "root", component, text }])} />
        <A2UISurface data={surface("b", [{ id: "root", component, text: `${text}2`, mt: "4" }])} />
      </ChakraProvider>,
    );
    expect(ruleOf(screen.getByText(text))).toContain("margin:0");
    const spaced = ruleOf(screen.getByText(`${text}2`));
    expect(spaced.indexOf("margin-top:var(--chakra-space-4)")).toBeGreaterThan(
      spaced.indexOf("margin:0"),
    );
  });
});
