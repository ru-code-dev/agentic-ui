import { openBlock } from "../../../scripts/e2e/workspace.ts";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { codeContrast, kitIds, showKit } from "./support/kits.ts";

// The Integration pages of every kit: the shared shell over the pages each kit's settings list.

const AA = 4.5;
const REQUEST = "Покажи форму заявки на карту";
const demo = (page: Page) => page.getByTestId("integration-demo");
const tab = (page: Page, name: RegExp | string) => page.getByRole("tab", { name });

/** The pages of the kit's Integration menu: link text and target. */
async function menuOf(page: Page): Promise<{ title: string; href: string }[]> {
  const links = page.locator('nav[aria-label="Интеграция"] a');
  await expect(links.first()).toBeVisible();
  return links.evaluateAll((nodes) =>
    nodes.map((node) => ({
      title: (node.textContent ?? "").trim(),
      href: node.getAttribute("href") ?? "",
    })),
  );
}

async function askFirstChat(page: Page): Promise<void> {
  const box = demo(page).getByRole("textbox").first();
  await box.fill(REQUEST);
  await demo(page)
    .getByRole("button", { name: /^Отправить/ })
    .first()
    .click();
}

/** A computed style property of the element. */
const styleOf = (locator: Locator, property: string) =>
  locator.evaluate((node, name) => getComputedStyle(node).getPropertyValue(name), property);

/** The border of a control: on the element, or on the wrapper a styled control draws it on. */
const borderOf = (locator: Locator) =>
  locator.evaluate((node) =>
    [node, node.parentElement]
      .map((candidate) => (candidate ? getComputedStyle(candidate).borderTopWidth : "0px"))
      .find((width) => width !== "0px"),
  );

const events = (page: Page, request: string) =>
  page.locator(`[data-testid="integration-event"][data-request="${request}"]`);

test("every kit's Integration menu opens its pages: header, Demo, and the Code tab shows the source that runs, readable", async ({
  page,
}) => {
  for (const id of await kitIds(page)) {
    await showKit(page, id, "/integration");
    const menu = await menuOf(page);
    expect(menu.length, id).toBeGreaterThan(0);
    for (const { title, href } of menu) {
      expect(href, id).toMatch(/^\/integration\/[a-z-]+\/$/);
      await page.locator(`nav[aria-label="Интеграция"] a[href="${href}"]`).click();
      await expect(
        page.getByRole("heading", { level: 1, name: title }),
        `${id} ${title}`,
      ).toBeVisible();
      await expect(demo(page)).toBeVisible();
      await tab(page, /^Код/).click();
      const code = page.getByRole("tabpanel", { name: "Код" });
      await expect(code).toContainText(`${href.split("/").at(-2)}.tsx`);
      const shown = page.getByTestId("highlighted-code");
      const text = await shown.innerText();
      expect(text.length, `${id} ${title}: code text`).toBeGreaterThan(300);
      expect(text, `${id} ${title}`).toContain("export function");
      expect(text, `${id} ${title}: imports as a host writes them`).not.toMatch(
        /from "\.\.?\/|src\//,
      );
      const tokens = await codeContrast(shown, "span");
      expect(tokens.length, `${id} ${title}: tokens`).toBeGreaterThan(5);
      expect(Math.min(...tokens), `${id} ${title}: contrast`).toBeGreaterThanOrEqual(AA);
    }
  }
});

test("every kit's host chat has a bordered input and send button, and the selected mode shows in its theme", async ({
  page,
}) => {
  for (const id of await kitIds(page)) {
    await showKit(page, id, "/integration/byo-chat");
    const field = demo(page).getByRole("textbox").first();
    const send = demo(page)
      .getByRole("button", { name: /^Отправить/ })
      .first();
    expect(await borderOf(field), `${id} input`).toBeDefined();
    expect(await borderOf(send), `${id} button`).toBeDefined();
    const selected = page.getByRole("radio", { name: "Scripted" });
    await expect(selected).toHaveAttribute("aria-checked", "true");
    expect(await styleOf(selected, "background-color"), `${id} selected mode`).not.toBe(
      "rgba(0, 0, 0, 0)",
    );
    expect(await styleOf(page.getByRole("radio", { name: "Live" }), "background-color")).toBe(
      "rgba(0, 0, 0, 0)",
    );
  }
});

test("the first page of every kit, Scripted: a request is logged, the answer is in JSON and its surfaces in Data model", async ({
  page,
}) => {
  for (const id of await kitIds(page)) {
    await showKit(page, id, "/integration");
    await expect(demo(page)).toHaveAttribute("data-mode", "scripted");
    await askFirstChat(page);
    await tab(page, /^События/).click();
    await expect(events(page, "POST /prompt").first(), id).toBeVisible();
    await expect(
      events(page, "POST /prompt").first().getByTestId("integration-event-status"),
    ).toHaveText("200");
    await tab(page, "JSON").click();
    await openBlock(page.getByTestId("integration-answer").first());
    await expect(page.getByTestId("integration-json")).toContainText("contractVersion");
    await tab(page, /^Модель данных/).click();
    await expect(page.getByTestId("integration-data-model").first(), id).toBeVisible();
    await tab(page, "Демо").click();
    await expect(
      demo(page)
        .getByText(/Покажи форму|форму заявки/)
        .first(),
    ).toBeVisible();
  }
});

test("the first page of every kit, Live: the question goes to the agent server through /api and its answer is shown", async ({
  page,
}) => {
  for (const id of await kitIds(page)) {
    await showKit(page, id, "/integration");
    await page.getByRole("radio", { name: "Live" }).click();
    await expect(demo(page)).toHaveAttribute("data-mode", "live");
    const prompt = page.waitForRequest((request) => request.url().endsWith("/api/prompt"));
    await askFirstChat(page);
    await prompt;
    await tab(page, /^События/).click();
    await expect(
      events(page, "POST /prompt").first().getByTestId("integration-event-status"),
      id,
    ).toHaveText("200", { timeout: 20_000 });
    await tab(page, "JSON").click();
    await openBlock(page.getByTestId("integration-answer").first());
    await expect(page.getByTestId("integration-json")).toContainText("Заявка на карту");
  }
});

test("every host-chat page of every kit: the host's frame draws bubbles, the busy state and the models; a surface action round-trips; Live lists the server's models", async ({
  page,
}) => {
  for (const id of await kitIds(page)) {
    await showKit(page, id, "/integration");
    const pages = (await menuOf(page)).map((entry) => entry.href);
    for (const href of pages) {
      await page.goto(href);
      await expect(demo(page)).toBeVisible();
      const frame = demo(page).getByTestId("host-chat");
      if ((await frame.count()) === 0) continue;
      const label = `${id} ${href}`;
      await expect(frame.getByRole("combobox", { name: "Модель" }), label).toContainText(
        "Сценарий",
      );
      await frame.getByRole("textbox", { name: "Сообщение хосту" }).fill("покажи карточку");
      await frame.getByRole("button", { name: "Отправить хосту" }).click();
      await expect(frame.getByTestId("host-busy"), label).toBeVisible();
      await expect(frame.getByTestId("host-busy")).toHaveCount(0);
      const asked = frame.locator('[data-testid="host-message"][data-role="user"]').first();
      const replied = frame.locator('[data-testid="host-message"][data-role="assistant"]').first();
      await expect(asked).toHaveText("покажи карточку");
      await expect(replied).not.toBeEmpty();
      expect(await styleOf(asked, "align-self"), label).toBe("flex-end");
      expect(await styleOf(asked, "border-radius")).not.toBe("0px");
      expect(await styleOf(asked, "background-color")).not.toBe(
        await styleOf(replied, "background-color"),
      );
      const button = frame.getByTestId("host-messages").getByRole("button").first();
      await expect(button, `${label}: the reply's surface has a button`).toBeVisible();
      await button.click();
      await expect(
        frame.locator('[data-testid="host-message"][data-role="user"]').nth(1),
        label,
      ).toHaveText(/^▶ \S+$/);
      await tab(page, /^События/).click();
      await expect(events(page, "POST /action").first()).toBeVisible();
      await expect(events(page, "GET /models").first(), label).toBeVisible();

      await page.getByRole("radio", { name: "Live" }).click();
      await expect(demo(page)).toHaveAttribute("data-mode", "live");
      await expect(
        demo(page).getByTestId("host-chat").getByRole("combobox", { name: "Модель" }),
        label,
      ).not.toContainText("Сценарий", { timeout: 15_000 });
    }
  }
});
