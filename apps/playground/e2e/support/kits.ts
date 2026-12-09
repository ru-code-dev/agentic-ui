import { expect, test, type Browser, type Locator, type Page } from "@playwright/test";

const KIT_OPTION = "kit-option-";

/** The ids of the kits the playground offers: the options of its kit selector, or the one kit when it has no selector. */
export async function kitIds(page: Page): Promise<string[]> {
  await page.goto("");
  const shell = page.locator("aside[data-kit]");
  await expect(shell).toBeVisible();
  const options = page.locator(`[data-testid^=${KIT_OPTION}]`);
  if ((await options.count()) === 0) return [(await shell.getAttribute("data-kit")) ?? ""];
  return options.evaluateAll(
    (nodes, prefix) =>
      nodes.map((node) => (node.getAttribute("data-testid") ?? "").slice(prefix.length)),
    KIT_OPTION,
  );
}

/** Opens `path` and shows the kit: picks it in the selector when there is one (the choice is persisted). */
export async function showKit(page: Page, id: string, path = "/"): Promise<void> {
  await page.goto(path);
  const option = page.getByTestId(`${KIT_OPTION}${id}`);
  if ((await option.count()) === 0) {
    await expect(page.locator("aside[data-kit]")).toHaveAttribute("data-kit", id);
    return;
  }
  await option.click();
  await expect(option).toHaveAttribute("aria-checked", "true");
}

/** Picks the kit in the selector of the page as it is (nothing to pick when the playground has one kit). */
export async function chooseKit(page: Page, id: string): Promise<void> {
  const option = page.getByTestId(`${KIT_OPTION}${id}`);
  if ((await option.count()) > 0) await option.click();
}

/** Opens the Agent page of the kit, waits for the server's model list, and starts a fresh chat (the browser keeps the last one). */
export async function openAgentOf(page: Page, id: string): Promise<void> {
  await showKit(page, id, "/agent");
  await expect(page.getByRole("combobox", { name: "Модель" })).toBeVisible({
    timeout: 15_000,
  });
  await freshAgentChat(page);
}

/** The Agent page shows its kept chat again after a load; a spec that wants a new one starts it as a user does. */
export async function freshAgentChat(page: Page): Promise<void> {
  await expect(page.getByTestId("agent-chat")).toHaveAttribute("data-restored", "true");
  if ((await page.getByTestId("chat-turn").count()) === 0) return;
  await page.getByRole("button", { name: "Новый чат" }).click();
  await expect(page.getByTestId("chat-turn")).toHaveCount(0);
}

/** One test that runs `body` for every kit of the playground, on one page (the chat of each kit is its own). */
export function kitTest(
  title: string,
  body: (page: Page, id: string, browser: Browser) => Promise<void>,
  timeoutMs = 60_000,
): void {
  test(title, async ({ page, browser }) => {
    test.setTimeout(timeoutMs);
    for (const id of await kitIds(page))
      await test.step(`kit ${id}`, async () => {
        await page.unrouteAll({ behavior: "wait" });
        await body(page, id, browser);
        await page.unrouteAll({ behavior: "ignoreErrors" });
      });
  });
}

/** The messages the workspace editor holds now: its "Copy JSON" button puts the text on the clipboard (buffers live in memory only). */
export const editorMessages = async (page: Page): Promise<unknown> => {
  await page.getByRole("button", { name: "Copy JSON" }).click();
  return JSON.parse(await page.evaluate(() => navigator.clipboard.readText()));
};

const READABLE_KEYS = new Set(["text", "label", "title"]);

/** Every literal text, label or title of the components in `messages`: what a preview may show. */
export function visibleTexts(value: unknown): string[] {
  if (typeof value !== "object" || value === null) return [];
  return Object.entries(value).flatMap(([key, child]) =>
    READABLE_KEYS.has(key) && typeof child === "string" && child.length > 2
      ? [child]
      : visibleTexts(child),
  );
}

interface Message {
  readonly updateComponents?: { readonly components?: Component[] };
  readonly updateDataModel?: {
    readonly path?: string;
    readonly value?: unknown;
  };
}

interface Component {
  readonly component?: unknown;
  readonly label?: unknown;
  readonly action?: { readonly event?: { readonly name?: unknown } };
}

/** The label a button shows: its literal, or the value its binding reads from an updateDataModel. */
function labelOf(label: unknown, messages: readonly Message[]): string | undefined {
  if (typeof label === "string") return label;
  const path = (label as { path?: unknown } | null)?.path;
  if (typeof path !== "string") return undefined;
  const bound = messages.find((message) => message.updateDataModel?.path === path);
  const value = bound?.updateDataModel?.value;
  return typeof value === "string" ? value : undefined;
}

/** The buttons of `messages` that fire an event, as a user finds them: by the label they show. */
export function buttonsWithEvents(raw: unknown): Array<{ label: string; event: string }> {
  const messages = raw as readonly Message[];
  return messages
    .flatMap((message) => message.updateComponents?.components ?? [])
    .flatMap(({ component, label, action }) => {
      const shown = labelOf(label, messages);
      return component === "Button" &&
        shown !== undefined &&
        typeof action?.event?.name === "string"
        ? [{ label: shown, event: action.event.name }]
        : [];
    });
}

/** Passes when at least one of `texts` is visible in the locator's scope (some may be in closed tabs). */
export async function expectSomeVisible(
  scope: Page | Locator | ReturnType<Page["frameLocator"]>,
  texts: readonly string[],
): Promise<void> {
  expect(texts.length).toBeGreaterThan(0);
  await expect
    .poll(
      async () => {
        for (const text of texts)
          if (await scope.getByText(text, { exact: true }).first().isVisible()) return true;
        return false;
      },
      { message: `none of ${JSON.stringify(texts.slice(0, 5))} is visible` },
    )
    .toBe(true);
}

/** Contrast ratios (WCAG) between the text colour of sampled code tokens and the code's background. */
export function codeContrast(scope: Locator, tokenSelector: string): Promise<number[]> {
  return scope.evaluate((root, selector) => {
    const canvas = document.createElement("canvas");
    canvas.width = 1;
    canvas.height = 1;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (context === null) throw new Error("no 2d canvas");
    const rgba = (css: string) => {
      context.clearRect(0, 0, 1, 1);
      context.fillStyle = "#000";
      context.fillStyle = css;
      context.fillRect(0, 0, 1, 1);
      const [r = 0, g = 0, b = 0, a = 0] = context.getImageData(0, 0, 1, 1).data;
      return { r, g, b, a: a / 255 };
    };
    // oxlint-disable-next-line unicorn/consistent-function-scoping -- locator.evaluate serialises this callback alone, so its helpers must live inside it
    const channel = (value: number) => {
      const c = value / 255;
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    };
    const luminance = ({ r, g, b }: { r: number; g: number; b: number }) =>
      0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
    const backgroundOf = (element: Element) => {
      for (let node: Element | null = element; node !== null; node = node.parentElement) {
        const color = rgba(getComputedStyle(node).backgroundColor);
        if (color.a > 0.99) return color;
      }
      return rgba("#ffffff");
    };
    return [...root.querySelectorAll(selector)]
      .filter((token) => (token.textContent ?? "").trim() !== "")
      .slice(0, 40)
      .map((token) => {
        const text = luminance(rgba(getComputedStyle(token).color));
        const background = luminance(backgroundOf(token));
        const [light, dark] = text > background ? [text, background] : [background, text];
        return (light + 0.05) / (dark + 0.05);
      });
  }, tokenSelector);
}
