import { describe, expect, it } from "vite-plus/test";
import indexHtml from "../../index.html?raw";
import { rememberTheme, THEME_HINT_KEY } from "./theme-hint.ts";

describe("theme hint", () => {
  it("remembers the theme of the kit shown", () => {
    rememberTheme("dark");
    expect(localStorage.getItem(THEME_HINT_KEY)).toBe("dark");
    rememberTheme("light");
    expect(localStorage.getItem(THEME_HINT_KEY)).toBe("light");
  });

  it("is read by index.html before the first paint, under the same key", () => {
    expect(indexHtml).toContain(`localStorage.getItem("${THEME_HINT_KEY}") === "dark"`);
    expect(indexHtml.indexOf("<script>")).toBeLessThan(indexHtml.indexOf("/src/main.tsx"));
  });
});
