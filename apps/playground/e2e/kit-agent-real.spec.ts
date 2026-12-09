import { expect, test, type Page } from "@playwright/test";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { lastTurn, preview, sendPrompt } from "../../../scripts/e2e/agent.ts";
import { privateAgentServer, routeAgentTo } from "./support/agent-server.ts";
import { kitIds, openAgentOf } from "./support/kits.ts";

// Tier 4 (playwright.real.config.ts only): the Agent page of every kit against the real agent server on the real
// qwen-code CLI and the machine's test LLM endpoint (named only by WORKFLOW/llm.env). The model answers in the
// catalog the page names; the page validates and renders it through the kit, and a button of the answer sends an
// action the model answers in turn.
const LLM_ENV = fileURLToPath(new URL("../../../WORKFLOW/llm.env", import.meta.url));
const RESTART_PORT = 8794;
const CODE_WORD = "Пеликан";

const PROMPTS = [
  "Покажи карточку клиента: имя «Иван Петров», телефон +7 900 000-00-00 и кнопку «Открыть профиль» с действием profile.open.",
  "Сделай сетку из трёх показателей: выручка 1.2 млн, заказы 340, клиенты 128.",
  "Покажи сообщение об успешной оплате: заголовок, пояснение и кнопку «Готово» с действием payment.done.",
  "Карточка заказа №1024: статус «В обработке», сумма 5 400 ₽ и кнопка «Повторить заказ» с действием order.repeat.",
] as const;

interface Answer {
  readonly status: string;
  readonly attempts: number;
  readonly durationMs: number;
  readonly messages: readonly unknown[];
}

/** Sends the prompt and returns the server's answer to it (a 409 of a lost chat is resent by the page). */
async function ask(page: Page, text: string): Promise<Answer> {
  const answered = page.waitForResponse((r) => r.url().endsWith("/api/prompt") && r.ok(), {
    timeout: 300_000,
  });
  await sendPrompt(page, text);
  return (await (await answered).json()) as Answer;
}

test.beforeEach(() => {
  test.skip(
    !existsSync(LLM_ENV),
    "tier 4 needs WORKFLOW/llm.env (the machine's test LLM endpoint)",
  );
});

test("the real model builds a valid UI for every kit and answers an action of it", async ({
  page,
}) => {
  for (const id of await kitIds(page)) {
    await test.step(`kit ${id}`, async () => {
      await openAgentOf(page, id);
      await expect(page.getByRole("combobox", { name: "Модель" })).not.toBeEmpty();
      const records: Answer[] = [];
      for (const prompt of PROMPTS) {
        const reply = await ask(page, prompt);
        records.push(reply);
        await expect(lastTurn(page).getByTestId("turn-status")).toHaveText("Интерфейс готов", {
          timeout: 30_000,
        });
        expect(reply.status).toBe("ok");
        expect(reply.messages.length).toBeGreaterThan(0);
        await expect(preview(page).getByRole("button").first()).toBeVisible();
      }
      const acted = page.waitForResponse((r) => r.url().endsWith("/api/action"), {
        timeout: 300_000,
      });
      await preview(page).getByRole("button").first().click();
      const action = (await (await acted).json()) as Answer;
      await expect(lastTurn(page).getByTestId("turn-request")).toContainText("Действие");
      await expect(lastTurn(page).getByTestId("turn-status")).toHaveText("Интерфейс готов", {
        timeout: 30_000,
      });
      expect(action.status).toBe("ok");
      console.log(
        `tier4 ${id}: ${JSON.stringify(
          [...records, action].map(({ status, attempts, durationMs }) => ({
            status,
            attempts,
            durationMs,
          })),
        )}`,
      );
    });
  }
});

test("a chat continued after the agent server restarted: the real model keeps the earlier conversation", async ({
  page,
}) => {
  for (const id of await kitIds(page)) {
    await test.step(`kit ${id}`, async () => {
      const first = await privateAgentServer(RESTART_PORT, true);
      await routeAgentTo(page, first.origin);
      await openAgentOf(page, id);
      await expect(page.getByRole("combobox", { name: "Модель" })).not.toBeEmpty();
      const remembered = await ask(
        page,
        `Запомни кодовое слово «${CODE_WORD}». Покажи карточку с заголовком «Кодовое слово» и этим словом.`,
      );
      expect(remembered.status).toBe("ok");
      await expect(lastTurn(page).getByTestId("turn-status")).toHaveText("Интерфейс готов", {
        timeout: 30_000,
      });
      await first.stop();
      const second = await privateAgentServer(RESTART_PORT, true);
      try {
        const continued = await ask(
          page,
          "Какое кодовое слово я просил запомнить? Покажи карточку с ним и напиши его в ответе.",
        );
        expect(continued.status).toBe("ok");
        await expect(lastTurn(page).getByTestId("turn-status")).toHaveText("Интерфейс готов", {
          timeout: 30_000,
        });
        await expect(page.getByTestId("agent-notice")).toContainText("история отправлена заново");
        await expect(lastTurn(page).getByTestId("turn-result"), id).toContainText(CODE_WORD);
        await expect(preview(page).getByText(CODE_WORD).first()).toBeVisible();
        console.log(
          `tier4 ${id} continued: ${JSON.stringify(
            [remembered, continued].map(({ status, attempts, durationMs }) => ({
              status,
              attempts,
              durationMs,
            })),
          )}`,
        );
      } finally {
        await second.stop();
        await page.unrouteAll({ behavior: "ignoreErrors" });
      }
    });
  }
});
