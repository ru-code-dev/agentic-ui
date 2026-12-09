import { expect, type Locator, type Page } from "@playwright/test";
import { EventEmitter, once } from "node:events";
import { watchConsole } from "../../../scripts/e2e/console.ts";
import { probeDesign } from "../../../scripts/e2e/design.ts";
import { deviceFrame, probeTheme } from "../../../scripts/e2e/theme.ts";
import { openPanel } from "../../../scripts/e2e/workspace.ts";
import { openWorkspaceOf, sidebarDemos } from "./support/kit-pages.ts";
import { kitTest, openAgentOf, showKit } from "./support/kits.ts";
import { setEditorText } from "./support/surfaces.ts";
import { namedLike } from "./support/names.ts";

/**
 * PG-19 on every route of EVERY kit: the theme of the kit, one design system, and the states of the shell. A kit's
 * previews are not the shell: they are left out of the design probe (the kit paints them).
 */

const KIT_CONTENT =
  "[data-testid^=scoped-], [data-testid=agent-preview], [data-testid=integration-demo], article[data-testid^=card-] .absolute, .cm-editor, pre.shiki";

interface Route {
  readonly path: string;
  readonly open: (page: Page, id: string) => Promise<void>;
}

async function routesOf(page: Page, id: string): Promise<Route[]> {
  await showKit(page, id);
  const [first] = (await sidebarDemos(page, "Components")).ids;
  return [
    { path: "/workspace", open: openWorkspaceOf },
    {
      path: "/components",
      open: async (p) => {
        await p.goto("/components");
        await expect(p.locator("article[data-testid^=card-]").first()).toBeVisible();
      },
    },
    {
      path: `/components/${first}`,
      open: async (p) => {
        await p.goto(`/components/${first}`);
        await expect(
          p.getByRole("heading", { level: 1, name: namedLike(String(first)) }),
        ).toBeVisible();
      },
    },
    {
      path: "/llm-context",
      open: async (p) => {
        await p.goto("/llm-context");
        await expect(p.getByTestId("token-count").locator("span").first()).toHaveText(/^[\d,]+$/, {
          timeout: 30_000,
        });
      },
    },
    { path: "/agent", open: openAgentOf },
  ];
}

kitTest(
  "[PG-19] every route has a document, surfaces and text in its kit's theme, and a visible focus ring",
  async (page, id) => {
    for (const { path, open } of await routesOf(page, id)) {
      const console = watchConsole(page);
      const where = `${id} ${path}`;
      await open(page, id);
      await expect.poll(async () => (await page.evaluate(probeTheme)).opaqueBackground).toBe(true);
      const probe = await page.evaluate(probeTheme);
      expect(probe.colorScheme, where).toBe(probe.htmlDark ? "dark" : "light");
      if (probe.htmlDark) {
        expect(probe.background, where).toBeLessThan(0.05);
        expect(probe.text, where).toBeGreaterThan(0.7);
        expect(probe.lightSurfaces, where).toEqual([]);
      } else {
        expect(probe.background, where).toBeGreaterThan(0.7);
        expect(probe.text, where).toBeLessThan(0.2);
        expect(probe.darkSurfaces, where).toEqual([]);
      }

      if (path === "/workspace") {
        const frame = await deviceFrame(page);
        // A dark kit's document paints its own opaque background (it may animate in); a light kit may leave
        // its body transparent over the frame's own light backdrop.
        await expect
          .poll(
            async () => (await frame.evaluate(probeTheme)).opaqueBackground || !probe.htmlDark,
            {
              message: where,
            },
          )
          .toBe(true);
        const preview = await frame.evaluate(probeTheme);
        if (probe.htmlDark) {
          expect(preview.background, where).toBeLessThan(0.05);
          expect(preview.lightSurfaces, where).toEqual([]);
        } else expect(preview.darkSurfaces, where).toEqual([]);
      }

      await page.locator("body").click({ position: { x: 1, y: 1 } });
      await page.keyboard.press("Tab");
      const focus = await page.evaluate(() => {
        const element = document.activeElement;
        if (element === null || element === document.body) return undefined;
        const style = getComputedStyle(element);
        return { outline: style.outlineStyle, shadow: style.boxShadow };
      });
      expect(focus, where).toBeDefined();
      expect(focus?.outline !== "none" || focus?.shadow !== "none", where).toBe(true);
      console.expectClean();
    }
  },
);

kitTest(
  "[PG-19] every route: type scale, spacing scale, subtle borders, Lucide icons",
  async (page, id) => {
    for (const { path, open } of await routesOf(page, id)) {
      const where = `${id} ${path}`;
      await open(page, id);
      const probe = await page.evaluate(probeDesign, KIT_CONTENT);
      for (const size of probe.fontSizes) {
        expect(size, `${where}: font sizes 10–30 px on a 0.5 px step`).toBeGreaterThanOrEqual(10);
        expect(size).toBeLessThanOrEqual(30);
        expect(Number.isInteger(size * 2), `${where}: font size ${size}`).toBe(true);
      }
      expect(
        probe.fontSizes.length,
        `${where}: type scale ${probe.fontSizes.join(", ")}`,
      ).toBeLessThanOrEqual(10);
      expect(
        probe.fontWeights.every((weight) => [400, 500, 600, 700].includes(weight)),
        where,
      ).toBe(true);
      for (const space of probe.spacings) {
        expect(Number.isInteger(space), `${where}: padding/gap ${space} px is a whole pixel`).toBe(
          true,
        );
        expect(space).toBeLessThanOrEqual(32);
      }
      expect(
        probe.spacings.length,
        `${where}: spacing scale ${probe.spacings.join(", ")}`,
      ).toBeLessThanOrEqual(16);
      expect(
        probe.loudBorders,
        `${where}: borders are subtle (contrast ≤ 2 against the page)`,
      ).toEqual([]);
      expect(probe.icons, where).toBeGreaterThan(0);
      expect(probe.foreignIcons, `${where}: every icon is a Lucide icon`).toEqual([]);
    }
  },
);

const backgroundOf = (locator: Locator) =>
  locator.evaluate((element) => getComputedStyle(element).backgroundColor);

const look = (locator: Locator) =>
  locator.evaluate((element) => {
    const style = getComputedStyle(element);
    return `${style.backgroundColor} ${style.color} ${style.borderColor}`;
  });

kitTest(
  "[PG-19] hover, pressed and active (selected) states, with transitions; menus float with elevation",
  async (page, id) => {
    await openWorkspaceOf(page, id);
    const [, second] = (await sidebarDemos(page, "Compositions")).ids;
    const example = page.getByTestId(`example-${second}`);
    const before = await backgroundOf(example);
    expect(
      await example.evaluate((element) => getComputedStyle(element).transitionDuration),
      id,
    ).not.toBe("0s");
    await example.hover();
    await expect.poll(() => backgroundOf(example), { message: id }).not.toBe(before);

    const tabs = page.getByRole("tab");
    const selected = tabs.and(page.locator("[data-active]")).first();
    const other = tabs.and(page.locator(":not([data-active])")).first();
    await page.mouse.move(0, 0);
    expect(await look(selected), `${id}: the selected tab stands out`).not.toBe(await look(other));

    await openAgentOf(page, id);
    const sample = page.getByRole("button", { name: "Пример" });
    const resting = await backgroundOf(sample);
    expect(
      await sample.evaluate((element) => getComputedStyle(element).transitionDuration),
    ).not.toBe("0s");
    await sample.hover();
    await page.mouse.down();
    await expect
      .poll(() => backgroundOf(sample), {
        message: `${id}: a pressed button shows feedback`,
      })
      .not.toBe(resting);
    await page.mouse.move(0, 0);
    await page.mouse.up();

    await page.getByRole("combobox", { name: "Модель" }).click();
    const menu = page.getByRole("listbox");
    await expect(menu).toBeVisible();
    const elevation = await menu.evaluate((element) => {
      for (let node: Element | null = element; node !== null; node = node.parentElement) {
        const shadow = getComputedStyle(node).boxShadow;
        if (shadow !== "none") return shadow;
      }
      return "none";
    });
    expect(elevation, `${id}: an open menu casts a shadow`).not.toBe("none");
  },
);

kitTest("[PG-19] empty, loading and error states", async (page, id) => {
  const console = watchConsole(page);
  await openAgentOf(page, id);
  await expect(page.locator("p", { hasText: "Новый чат" })).toBeVisible();
  await expect(page.locator("p", { hasText: "Здесь появится интерфейс" })).toBeVisible();

  await openWorkspaceOf(page, id);
  await openPanel(page, /Events/);
  await expect(page.getByText("No events yet")).toBeVisible();
  await openPanel(page, /Errors/);
  await expect(page.getByText("No errors")).toBeVisible();
  await setEditorText(page, '[{"version": "v0.9",}]');
  await expect(page.getByTestId("editor-status")).toContainText("Invalid JSON");
  await expect(page.getByTestId("error-row")).toContainText(["JSON"]);

  const gate = new EventEmitter();
  const opened = once(gate, "open");
  await page.route("**/tokenizers/qwen2.5/tokenizer.json", async (route) => {
    await opened;
    await route.continue();
  });
  await page.goto("/llm-context");
  const loading = page.getByTestId("token-count").getByRole("status");
  await expect(loading, id).toBeVisible();
  expect(await loading.evaluate((svg) => getComputedStyle(svg).animationName)).not.toBe("none");
  gate.emit("open");
  await expect(page.getByTestId("token-count").locator("span").first()).toHaveText(/^[\d,]+$/, {
    timeout: 30_000,
  });
  await page.unroute("**/tokenizers/qwen2.5/tokenizer.json");
  console.expectClean();
});
