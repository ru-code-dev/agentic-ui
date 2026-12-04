import { dataModelEditor, openBlock } from "../../../scripts/e2e/workspace.ts";
import { expect, test, type Page, type Request } from "@playwright/test";
import { lastTurn, preview, PROMPT, sendPrompt } from "../../../scripts/e2e/agent.ts";
import { privateAgentServer, routeAgentTo } from "./support/agent-server.ts";
import { TITLE } from "./support/agent-kit.ts";
import { freshAgentChat, kitTest, openAgentOf, showKit } from "./support/kits.ts";

/**
 * The Agent page keeps every chat of a kit in the browser: the current one comes back after a reload with its
 * turns, its surfaces and the tabs' data; «Чаты» lists the kit's chats to open, continue or delete; a server that
 * lost the chat (restarted) gets it again and the agent continues with the earlier conversation.
 */

const RESTART_PORT = 8792;
const FIRST_LINE = PROMPT.split("\n")[0] ?? "";

const chatList = (page: Page) => page.getByTestId("chat-list-item");
const openChats = async (page: Page) => {
  await page.getByRole("button", { name: "Чаты" }).click();
  await expect(page.getByTestId("chats-panel")).toBeVisible();
};

async function reopenAgent(page: Page, id: string): Promise<void> {
  await showKit(page, id, "/agent");
  await expect(page.getByTestId("agent-chat")).toHaveAttribute("data-restored", "true");
}

kitTest(
  "the current chat comes back after a reload: turns, preview, Events / Data model / JSON, and the chat list",
  async (page, id) => {
    await openAgentOf(page, id);
    const answered = page.waitForResponse((r) => r.url().endsWith("/api/prompt"));
    await sendPrompt(page, PROMPT);
    await expect(lastTurn(page).getByTestId("turn-status")).toHaveText("Интерфейс готов");
    const answer = (await (await answered).json()) as unknown;
    await page.reload();
    await expect(page.getByTestId("agent-chat")).toHaveAttribute("data-restored", "true");
    await expect(page.getByTestId("chat-turn"), id).toHaveCount(1);
    await expect(lastTurn(page).getByTestId("turn-request")).toContainText(FIRST_LINE);
    await expect(lastTurn(page).getByTestId("turn-status")).toHaveText("Интерфейс готов");
    await expect(preview(page).getByText(TITLE)).toBeVisible();
    await page.getByRole("tab", { name: /^События/ }).click();
    await expect(page.getByTestId("event-row").first()).toContainText("prompt → ok");
    await page.getByRole("tab", { name: /^Модель данных/ }).click();
    await expect(await dataModelEditor(page)).toHaveValue(/Заявка не отправлена/);
    await page.getByRole("tab", { name: /^JSON/ }).click();
    const shown = (
      await (
        await openBlock(page.getByTestId("turn-answer"))
      )
        .getByTestId("highlighted-code")
        .innerText()
    ).replaceAll(" ", " ");
    expect(JSON.parse(shown), `${id}: the JSON tab shows the saved answer`).toEqual(answer);
    await openChats(page);
    await expect(chatList(page)).toHaveCount(1);
    await expect(chatList(page).first()).toHaveAttribute("aria-current", "true");
    await expect(chatList(page).first().getByTestId("chat-list-title")).toHaveText(
      PROMPT.trim().replace(/\s+/g, " "),
    );
  },
);

kitTest(
  "«Чаты»: a new chat, an earlier one opened and continued, one deleted after a confirmation; the list survives a reload",
  async (page, id) => {
    await openAgentOf(page, id);
    await sendPrompt(page, PROMPT);
    await expect(lastTurn(page).getByTestId("turn-status")).toHaveText("Интерфейс готов");
    await page.getByRole("button", { name: "Новый чат" }).click();
    await expect(page.getByTestId("chat-turn")).toHaveCount(0);
    await expect(preview(page).getByText(TITLE)).toHaveCount(0);
    await sendPrompt(page, "Покажи другую форму #second");
    await expect(lastTurn(page).getByTestId("turn-status")).toHaveText("Интерфейс готов");
    await page.reload();
    await expect(page.getByTestId("agent-chat")).toHaveAttribute("data-restored", "true");
    await expect(lastTurn(page).getByTestId("turn-request")).toContainText("#second");
    await openChats(page);
    await expect(chatList(page)).toHaveCount(2);
    await expect(chatList(page).nth(0)).toHaveAttribute("aria-current", "true");
    await chatList(page).nth(1).getByTestId("chat-list-title").click();
    await expect(page.getByTestId("chats-panel")).toHaveCount(0);
    await expect(lastTurn(page).getByTestId("turn-request")).toContainText(FIRST_LINE);
    await expect(preview(page).getByText(TITLE)).toBeVisible();
    await sendPrompt(page, "Продолжаем");
    await expect(page.getByTestId("chat-turn")).toHaveCount(2);
    await expect(lastTurn(page).getByTestId("turn-status")).toHaveText("Интерфейс готов");
    await page.reload();
    await expect(page.getByTestId("agent-chat")).toHaveAttribute("data-restored", "true");
    await expect(page.getByTestId("chat-turn")).toHaveCount(2);
    await openChats(page);
    await expect(chatList(page).nth(0)).toHaveAttribute("aria-current", "true");
    await chatList(page).nth(0).getByRole("button", { name: "Удалить чат" }).click();
    await expect(page.getByTestId("chat-delete-confirm")).toContainText("Удалить?");
    await page.getByRole("button", { name: "Нет", exact: true }).click();
    await expect(chatList(page)).toHaveCount(2);
    await chatList(page).nth(0).getByRole("button", { name: "Удалить чат" }).click();
    await page.getByRole("button", { name: "Да", exact: true }).click();
    await expect(chatList(page)).toHaveCount(1);
    await expect(page.getByTestId("chat-turn")).toHaveCount(0);
    await expect(chatList(page).first().getByTestId("chat-list-title")).toContainText("#second");
    await freshAgentChat(page);
  },
);

kitTest(
  "a server that lost the chat (restarted mid-chat) gets it again once, the page says so, and the agent's next reply uses the earlier conversation",
  async (page, id) => {
    const first = await privateAgentServer(RESTART_PORT);
    await routeAgentTo(page, first.origin);
    await openAgentOf(page, id);
    await sendPrompt(page, PROMPT);
    await expect(lastTurn(page).getByTestId("turn-status")).toHaveText("Интерфейс готов");
    await first.stop();
    const second = await privateAgentServer(RESTART_PORT);
    try {
      const sent: Record<string, unknown>[] = [];
      const noted = (request: Request) => {
        if (request.url().endsWith("/api/prompt"))
          sent.push(request.postDataJSON() as Record<string, unknown>);
      };
      page.on("request", noted);
      await sendPrompt(page, "Продолжи заявку");
      await expect(lastTurn(page).getByTestId("turn-status")).toHaveText("Интерфейс готов", {
        timeout: 30_000,
      });
      await expect(lastTurn(page).getByTestId("turn-result")).toContainText(
        `Продолжаю: ранее вы просили «${FIRST_LINE}`,
      );
      await expect(page.getByTestId("agent-notice")).toContainText("история отправлена заново");
      await expect(page.getByTestId("agent-notice")).toContainText("ответов применено снова: 1");
      expect(sent.map((body) => [body["continued"], body["history"] !== undefined])).toEqual([
        [true, false],
        [true, true],
      ]);
      expect(sent[1]?.["history"]).toMatchObject({
        replies: [expect.any(Array)],
        turns: [{ request: { kind: "prompt", text: PROMPT.trim() }, text: "Интерфейс готов." }],
      });
      await expect(preview(page).getByText(TITLE)).toBeVisible();
      await sendPrompt(page, "Ещё раз");
      await expect(page.getByTestId("chat-turn")).toHaveCount(3);
      await expect(lastTurn(page).getByTestId("turn-status")).toHaveText("Интерфейс готов");
      expect(sent).toHaveLength(3);
      expect(sent[2]?.["history"]).toBeUndefined();
      page.off("request", noted);
      await reopenAgent(page, id);
      await expect(page.getByTestId("chat-turn")).toHaveCount(3);
      await freshAgentChat(page);
    } finally {
      await second.stop();
    }
  },
  180_000,
);

test.afterEach(async ({ page }) => {
  await page.unrouteAll({ behavior: "ignoreErrors" });
});
