import type { Page } from "@playwright/test";

const PROPERTIES = [
  "backgroundColor",
  "color",
  "padding",
  "margin",
  "borderTopWidth",
  "borderTopStyle",
  "borderTopColor",
  "borderRadius",
  "fontFamily",
  "fontSize",
  "fontWeight",
  "lineHeight",
  "textTransform",
  "boxSizing",
] as const;

export type StyleSnapshot = Readonly<Record<string, Readonly<Record<string, string>>>>;

/**
 * Computed styles of the shell's own elements (the elements that exist on the page) and of bare
 * `button`, `textarea` and `h2` probes, which see every global rule the page carries.
 */
export function shellStyles(page: Page): Promise<StyleSnapshot> {
  return page.evaluate((properties) => {
    const buttons = [...document.querySelectorAll("button")];
    const shell: Record<string, Element | null | undefined> = {
      navLink: document.querySelector('nav[aria-label="Pages"] a:not([aria-current])'),
      resetButton: buttons.find((button) => button.textContent?.trim() === "Reset all"),
      sendButton: buttons.find((button) => button.textContent?.trim() === "Отправить"),
      tab: document.querySelector('[role="tab"][aria-selected="false"]'),
      textarea: document.querySelector("textarea"),
    };
    const probes = ["button", "textarea", "h2"].map((tag) => document.createElement(tag));
    for (const probe of probes) document.body.append(probe);
    const elements = new Map<string, Element>();
    for (const [name, element] of Object.entries(shell)) if (element) elements.set(name, element);
    for (const probe of probes) elements.set(`probe-${probe.tagName.toLowerCase()}`, probe);
    const snapshot: Record<string, Record<string, string>> = {};
    for (const [name, element] of elements) {
      const computed = getComputedStyle(element);
      snapshot[name] = Object.fromEntries(
        properties.map((property) => [property, computed[property]]),
      );
    }
    for (const probe of probes) probe.remove();
    return snapshot;
  }, PROPERTIES);
}
