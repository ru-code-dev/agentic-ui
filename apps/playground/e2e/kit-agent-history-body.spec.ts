import { expect, test, type Page, type Request } from "@playwright/test";
import { lastTurn, sendPrompt } from "../../../scripts/e2e/agent.ts";
import { privateAgentServer, routeAgentTo } from "./support/agent-server.ts";
import { freshAgentChat, kitTest, openAgentOf } from "./support/kits.ts";

/**
 * A data-heavy chat (replies of 120 KB each) and a very long paste after the server lost the chat: the resent
 * history leaves the paste its room in the server's 1 MiB request body, so the server answers 200 instead of 413.
 */

const RESTART_PORT = 8795;
const SERVER_BODY = 1_048_576;
const ANSWERED = 6;
const PASTE = `Данные:\n${"id;имя;город;сумма\n1;Иван Петров;Новосибирск;100\n".repeat(5500)}Покажи таблицу.`;

/** A paste is one input event with the whole text (`fill` types a long text in quadratic time). */
async function paste(page: Page, text: string): Promise<void> {
  await page.getByRole("textbox", { name: "Данные и инструкция" }).evaluate((field, value) => {
    const set = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set;
    set?.call(field, value);
    field.dispatchEvent(new Event("input", { bubbles: true }));
  }, text);
  await page.getByRole("button", { name: "Отправить", exact: true }).click();
}

kitTest(
  "a long chat and a 460 KB paste after a server restart: the chat is resent within the body limit and the agent continues",
  async (page, id) => {
    const first = await privateAgentServer(RESTART_PORT);
    await routeAgentTo(page, first.origin);
    await openAgentOf(page, id);
    for (let turn = 0; turn < ANSWERED; turn += 1) {
      await sendPrompt(page, `Покажи отчёт ${turn} #big`);
      await expect(page.getByTestId("chat-turn")).toHaveCount(turn + 1);
      await expect(lastTurn(page).getByTestId("turn-status")).toHaveText("Интерфейс готов", {
        timeout: 30_000,
      });
    }
    await first.stop();
    const second = await privateAgentServer(RESTART_PORT);
    try {
      const sent: { status: number | undefined; size: number }[] = [];
      const noted = async (request: Request) => {
        if (!request.url().endsWith("/api/prompt")) return;
        const response = await request.response();
        sent.push({ status: response?.status(), size: request.postDataBuffer()?.length ?? 0 });
      };
      page.on("requestfinished", noted);
      await paste(page, PASTE);
      await expect(lastTurn(page).getByTestId("turn-status")).toHaveText("Интерфейс готов", {
        timeout: 60_000,
      });
      await expect(page.getByTestId("agent-notice")).toContainText("история отправлена заново");
      expect(sent.map(({ status }) => status)).toEqual([409, 200]);
      expect(sent[1]?.size).toBeLessThanOrEqual(SERVER_BODY);
      expect(sent[1]?.size).toBeGreaterThan(SERVER_BODY - 300_000);
      page.off("requestfinished", noted);
      await freshAgentChat(page);
    } finally {
      await second.stop();
    }
  },
  240_000,
);

test.afterEach(async ({ page }) => {
  await page.unrouteAll({ behavior: "ignoreErrors" });
});
