import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { probeTheme, type ThemeProbe } from "../../../scripts/e2e/theme.ts";
import { kitIds, showKit } from "./support/kits.ts";
import { shellStyles, type StyleSnapshot } from "./support/shell-styles.ts";

/**
 * Every kit paints its own theme (kit-design.spec.ts checks every route): the shell follows it, a reload
 * never flashes the other theme, and a kit's previews do not leak styles into the shell.
 */

const expectConsistent = (probe: ThemeProbe, where: string) => {
  expect(probe.colorScheme, where).toBe(probe.htmlDark ? "dark" : "light");
  if (probe.htmlDark) {
    expect(probe.background, where).toBeLessThan(0.2);
    expect(probe.text, where).toBeGreaterThan(0.5);
  } else {
    expect(probe.background, where).toBeGreaterThan(0.7);
    expect(probe.text, where).toBeLessThan(0.2);
  }
};

test("the shell paints the theme of the kit it shows", async ({ page }) => {
  for (const id of await kitIds(page)) {
    await showKit(page, id);
    await page.waitForLoadState("networkidle");
    expectConsistent(await page.evaluate(probeTheme), `showing ${id}`);
  }
});

async function openRecorded(context: BrowserContext, id: string): Promise<Page> {
  const page = await context.newPage();
  await page.addInitScript((kit) => {
    localStorage.setItem("agentic-ui-playground", JSON.stringify({ state: { kit }, version: 1 }));
    const states: boolean[] = [];
    Object.assign(window, { darkStates: states });
    const record = () => states.push(document.documentElement.classList.contains("dark"));
    new MutationObserver(record).observe(document, {
      subtree: true,
      attributes: true,
      attributeFilter: ["class"],
    });
    addEventListener("DOMContentLoaded", record);
  }, id);
  return page;
}

test("a reload never flashes the other theme: the class of <html> is the same from the first frame on", async ({
  page,
  context,
}) => {
  for (const id of await kitIds(page)) {
    const recorded = await openRecorded(context, id);
    await recorded.goto("/");
    await recorded.waitForLoadState("networkidle");
    await recorded.reload();
    await recorded.waitForLoadState("networkidle");
    const states = await recorded.evaluate(
      () => (window as unknown as { darkStates: boolean[] }).darkStates,
    );
    expect(states.length, id).toBeGreaterThan(0);
    expect(
      new Set(states).size,
      `${id}: <html> class over the load ${JSON.stringify(states)}`,
    ).toBe(1);
    await recorded.close();
  }
});

const SHELL_ELEMENTS = ["navLink", "resetButton", "probe-button", "probe-textarea", "probe-h2"];

/** The shell's elements keep their computed styles (a hover transition on the way is waited out). */
async function expectShellUnchanged(page: Page, baseline: StyleSnapshot, where: string) {
  await page.mouse.move(640, 400);
  await expect
    .poll(
      async () => {
        const now = await shellStyles(page);
        return SHELL_ELEMENTS.filter(
          (name) => JSON.stringify(now[name]) !== JSON.stringify(baseline[name]),
        );
      },
      { message: where },
    )
    .toEqual([]);
}

test("the shell's elements look the same with a kit's previews mounted, on Workspace and Components", async ({
  page,
}) => {
  for (const id of await kitIds(page)) {
    await showKit(page, id, "/llm-context");
    await expect(page.getByTestId("token-count").locator("span").first()).toHaveText(/^[\d,]+$/, {
      timeout: 30_000,
    });
    await expect(
      page.locator("[data-testid^=snippet-]"),
      `${id}: LLM context mounts no kit preview`,
    ).toHaveCount(0);
    await page.mouse.move(640, 400);
    await page.waitForTimeout(500);
    const baseline = await shellStyles(page);
    expect(Object.keys(baseline)).toEqual(expect.arrayContaining(SHELL_ELEMENTS));

    await page.goto("/");
    await page.locator("[data-testid^=example-]").first().click();
    await expect(page.getByTestId("editor-status")).toHaveText("Valid");
    await expectShellUnchanged(page, baseline, `${id}: Workspace`);

    await page.goto("/components");
    await expect(page.locator("article[data-testid^=card-]").first()).toBeVisible();
    await expect(page.locator("[data-testid^=snippet-]").first()).toBeAttached();
    await expectShellUnchanged(page, baseline, `${id}: Components`);
  }
});
