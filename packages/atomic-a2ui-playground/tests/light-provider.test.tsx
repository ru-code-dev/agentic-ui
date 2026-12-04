import { useColorMode } from "@chakra-ui/react";
import { render } from "@testing-library/react";
import { useEffect, useRef } from "react";
import { beforeEach, describe, expect, it } from "vite-plus/test";
import { LightProvider } from "../src/light-provider.tsx";

const mount = () =>
  render(
    <LightProvider>
      <span>inside</span>
    </LightProvider>,
  );

const Toggle = () => {
  const { toggleColorMode } = useColorMode();
  const toggled = useRef(false);
  useEffect(() => {
    if (toggled.current) return;
    toggled.current = true;
    toggleColorMode();
  }, [toggleColorMode]);
  return null;
};

describe("LightProvider", () => {
  beforeEach(() => {
    localStorage.clear();
    document.body.className = "";
  });

  it("renders its children", () => {
    expect(mount().getByText("inside")).toBeTruthy();
  });

  it("ignores a dark mode stored by the host's own Chakra app", () => {
    localStorage.setItem("chakra-ui-color-mode", "dark");
    mount();
    expect(document.body.className).not.toContain("dark");
  });

  it("does not write the host's color-mode storage key", () => {
    mount();
    expect(localStorage.getItem("chakra-ui-color-mode")).toBeNull();
  });

  it("never writes the host's color-mode storage, even when the mode changes", () => {
    render(
      <LightProvider>
        <Toggle />
      </LightProvider>,
    );
    expect(localStorage.getItem("chakra-ui-color-mode")).toBeNull();
  });

  it("injects no global CSS that affects the page", () => {
    const before = document.querySelectorAll("style[data-emotion]").length;
    mount();
    const injected = Array.from(document.querySelectorAll("style[data-emotion]"))
      .slice(before)
      .map((style) => style.textContent || "");
    const hasGlobalResets = injected.some(
      (css) =>
        css.includes("button{background:") ||
        css.includes("padding:0") ||
        css.includes("border-width:0") ||
        css.includes("h1,h2,h3,h4,h5,h6{"),
    );
    expect(hasGlobalResets).toBe(false);
  });
});
