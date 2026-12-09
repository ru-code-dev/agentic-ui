import { expect, test, type Request } from "@playwright/test";
import { lastTurn, sendPrompt } from "../../../scripts/e2e/agent.ts";
import { privateAgentServer, routeAgentTo } from "./support/agent-server.ts";
import { freshAgentChat, kitTest, openAgentOf } from "./support/kits.ts";

/**
 * A chat whose turn is longer than the server's 20000 characters (a pasted table) continues after the server lost
 * it: the page resends the chat with the text cut to the server's limit, says so, and the server answers 200.
 */

const RESTART_PORT = 8794;
const SERVER_TURN_CHARS = 20_000;
const FIRST_LINE = "Данные заявок:";
const PASTE = `${FIRST_LINE}\n${"id;имя;сумма\n1;Иван;100\n".repeat(1100)}😀\nПокажи форму заявки.`;

kitTest(
  "a pasted prompt longer than the server's turn limit: after a server restart the chat is resent cut, the page says so, the agent continues",
  async (page, id) => {
    expect(PASTE.length).toBeGreaterThan(25_000);
    const first = await privateAgentServer(RESTART_PORT);
    await routeAgentTo(page, first.origin);
    await openAgentOf(page, id);
    await sendPrompt(page, PASTE);
    await expect(lastTurn(page).getByTestId("turn-status")).toHaveText("Интерфейс готов", {
      timeout: 30_000,
    });
    await first.stop();
    const second = await privateAgentServer(RESTART_PORT);
    try {
      const sent: { status: number | undefined; body: Record<string, unknown> }[] = [];
      const noted = async (request: Request) => {
        if (!request.url().endsWith("/api/prompt")) return;
        const response = await request.response();
        sent.push({
          status: response?.status(),
          body: request.postDataJSON() as Record<string, unknown>,
        });
      };
      page.on("requestfinished", noted);
      await sendPrompt(page, "Продолжи заявку");
      await expect(lastTurn(page).getByTestId("turn-status")).toHaveText("Интерфейс готов", {
        timeout: 30_000,
      });
      await expect(lastTurn(page).getByTestId("turn-result")).toContainText(
        `Продолжаю: ранее вы просили «${FIRST_LINE}`,
      );
      await expect(page.getByTestId("agent-notice")).toContainText("история отправлена заново");
      await expect(page.getByTestId("agent-notice")).toContainText(
        "содержимое обрезано до 20000 символов",
      );
      expect(sent.map(({ status }) => status)).toEqual([409, 200]);
      const history = sent[1]?.body["history"] as { turns: { request: { text: string } }[] };
      expect([...(history.turns[0]?.request.text ?? "")]).toHaveLength(SERVER_TURN_CHARS);
      page.off("requestfinished", noted);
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
