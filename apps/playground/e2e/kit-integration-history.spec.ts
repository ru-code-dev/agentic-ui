import { openBlock } from "../../../scripts/e2e/workspace.ts";
import { expect, test, type Page } from "@playwright/test";
import { privateAgentServer, routeAgentTo } from "./support/agent-server.ts";
import { kitIds, showKit } from "./support/kits.ts";

/**
 * The host-chat Integration pages keep every chat in the browser, per kit, page and mode: the current one comes
 * back after a reload with its messages, surfaces and the Events / Data model / JSON tabs; «Чаты» lists them to
 * open, continue or delete; a server that lost the chat (the Scripted one after a reload, the real one after a
 * restart) gets it again and continues it. A kit's other Integration pages keep their own behaviour: no chats.
 */

const RESTART_PORT = 8793;
const REQUEST = "покажи карточку";

const demo = (page: Page) => page.getByTestId("integration-demo");
const frame = (page: Page) => demo(page).getByTestId("host-chat");
const tab = (page: Page, name: RegExp | string) => page.getByRole("tab", { name });
const messages = (page: Page, role: "user" | "assistant") =>
  frame(page).locator(`[data-testid="host-message"][data-role="${role}"]`);
const chatList = (page: Page) => page.getByTestId("chat-list-item");

/** The Integration pages of the kit that are host chats (the others keep no chats). */
async function hostChatPages(page: Page, id: string): Promise<string[]> {
  await showKit(page, id, "/integration");
  const links = page.locator('nav[aria-label="Интеграция"] a');
  await expect(links.first()).toBeVisible();
  const hrefs = await links.evaluateAll((nodes) =>
    nodes.map((node) => node.getAttribute("href") ?? ""),
  );
  const pages: string[] = [];
  for (const href of hrefs) {
    await page.goto(href);
    await expect(demo(page)).toBeVisible();
    if ((await frame(page).count()) > 0) pages.push(href);
    else await expect(page.getByRole("button", { name: "Чаты" }), `${id} ${href}`).toHaveCount(0);
  }
  return pages;
}

async function askHost(page: Page, text: string): Promise<void> {
  await frame(page).getByRole("textbox", { name: "Сообщение хосту" }).fill(text);
  await frame(page).getByRole("button", { name: "Отправить хосту" }).click();
  await expect(frame(page).getByTestId("host-busy")).toBeVisible();
  await expect(frame(page).getByTestId("host-busy")).toHaveCount(0, { timeout: 30_000 });
}

const restored = (page: Page) => expect(frame(page)).toHaveAttribute("data-restored", "true");

test("every host-chat page: the chat comes back after a reload (messages, surface, tabs), the list opens, continues and deletes chats; the other pages keep none", async ({
  page,
}) => {
  test.setTimeout(180_000);
  for (const id of await kitIds(page)) {
    for (const href of await hostChatPages(page, id)) {
      const label = `${id} ${href}`;
      await page.goto(href);
      await restored(page);
      await askHost(page, REQUEST);
      const button = frame(page).getByTestId("host-messages").getByRole("button").first();
      await expect(button, `${label}: the reply's surface`).toBeVisible();
      await page.reload();
      await restored(page);
      await expect(messages(page, "user"), label).toHaveCount(1);
      await expect(messages(page, "user").first()).toHaveText(REQUEST);
      await expect(
        frame(page).getByTestId("host-messages").getByRole("button").first(),
      ).toBeVisible();
      await tab(page, /^События/).click();
      await expect(
        page.locator('[data-testid="integration-event"][data-request="POST /prompt"]').first(),
      ).toBeVisible();
      await tab(page, "JSON").click();
      await openBlock(page.getByTestId("integration-answer").first());
      await expect(page.getByTestId("integration-json")).toContainText("contractVersion");
      await tab(page, /^Модель данных/).click();
      await expect(page.getByTestId("integration-data-model").first(), label).toBeVisible();
      await tab(page, "Демо").click();

      await frame(page).getByTestId("host-messages").getByRole("button").first().click();
      await expect(messages(page, "user").nth(1)).toHaveText(/^▶ /);
      await expect(frame(page).getByTestId("host-busy")).toBeVisible();
      await expect(frame(page).getByTestId("host-busy")).toHaveCount(0);
      await expect(
        messages(page, "assistant").nth(1),
        `${label}: the lost chat is sent again`,
      ).toContainText("история отправлена заново");
      await expect(messages(page, "assistant").last()).not.toContainText("Ошибка");

      await frame(page).getByRole("button", { name: "Новый чат" }).click();
      await expect(messages(page, "user")).toHaveCount(0);
      await askHost(page, "вторая карточка");
      await expect(
        frame(page).getByTestId("host-messages").getByRole("button").first(),
        `${label}: the new chat shows its card`,
      ).toBeVisible();
      await expect(frame(page).getByRole("alert")).toHaveCount(0);
      await page.getByRole("button", { name: "Чаты" }).click();
      await expect(chatList(page), label).toHaveCount(2);
      await expect(chatList(page).nth(0)).toHaveAttribute("aria-current", "true");
      await expect(chatList(page).nth(1).getByTestId("chat-list-title")).toHaveText(REQUEST);
      await chatList(page).nth(1).getByTestId("chat-list-title").click();
      await expect(messages(page, "user").first()).toHaveText(REQUEST);
      await page.reload();
      await restored(page);
      await expect(
        messages(page, "user").first(),
        `${label}: the opened chat stays current`,
      ).toHaveText(REQUEST);
      await page.getByRole("button", { name: "Чаты" }).click();
      await chatList(page).nth(0).getByRole("button", { name: "Удалить чат" }).click();
      await page.getByRole("button", { name: "Нет", exact: true }).click();
      await expect(chatList(page)).toHaveCount(2);
      await chatList(page).nth(0).getByRole("button", { name: "Удалить чат" }).click();
      await page.getByRole("button", { name: "Да", exact: true }).click();
      await expect(chatList(page)).toHaveCount(1);
      await expect(messages(page, "user")).toHaveCount(0);
    }
  }
});

test("Live: the agent server restarted mid-chat gets the chat again and its reply uses the earlier conversation", async ({
  page,
}) => {
  test.setTimeout(240_000);
  for (const id of await kitIds(page)) {
    const [href] = await hostChatPages(page, id);
    if (href === undefined) continue;
    const label = `${id} ${href}`;
    const first = await privateAgentServer(RESTART_PORT);
    await routeAgentTo(page, first.origin);
    await page.goto(href);
    await page.getByRole("radio", { name: "Live" }).click();
    await expect(demo(page)).toHaveAttribute("data-mode", "live");
    await restored(page);
    await askHost(page, "Покажи форму заявки на карту");
    await expect(
      frame(page).getByTestId("host-messages").getByRole("button").first(),
      label,
    ).toBeVisible();
    await first.stop();
    const second = await privateAgentServer(RESTART_PORT);
    try {
      await askHost(page, "Продолжи");
      await expect(messages(page, "assistant").nth(1)).toContainText("история отправлена заново");
      await expect(messages(page, "assistant").last(), label).toContainText(
        "Продолжаю: ранее вы просили «Покажи форму заявки на карту",
      );
    } finally {
      await second.stop();
      await page.unrouteAll({ behavior: "ignoreErrors" });
    }
  }
});
