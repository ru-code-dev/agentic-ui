import { expect } from "@playwright/test";
import { lastTurn, preview, PROMPT, sendPrompt } from "../../../scripts/e2e/agent.ts";
import { TITLE } from "./support/agent-kit.ts";
import { kitTest, openAgentOf } from "./support/kits.ts";

// The Agent page after a turn that failed: what «Повторить» sends, and what the page shows once a later turn succeeds.

kitTest(
  "[FX-06] a failing server is a problem card with the request and status, and Повторить asks again as a new chat: no `continued`, no history, no notice",
  async (page, id) => {
    await openAgentOf(page, id);
    await page.route("**/api/prompt", (route) =>
      route.fulfill({
        status: 503,
        contentType: "application/json",
        body: '{"error":"unavailable","message":"сервис временно недоступен"}',
      }),
    );
    await sendPrompt(page, PROMPT);
    await expect(lastTurn(page).getByTestId("turn-status")).toHaveText("Ошибка запроса");
    const problem = lastTurn(page).getByTestId("turn-problem");
    await expect(problem.getByTestId("problem-title")).toHaveText("сервис временно недоступен");
    await expect(problem.getByTestId("problem-request")).toHaveText("POST /api/prompt");
    await expect(problem.getByTestId("problem-status")).toHaveText("503");
    await page.unroute("**/api/prompt");
    const retried = page.waitForRequest((request) => request.url().endsWith("/api/prompt"));
    await lastTurn(page).getByRole("button", { name: "Повторить" }).click();
    expect(
      (await retried).postDataJSON(),
      `${id}: a chat the server never accepted is sent as a new one`,
    ).not.toHaveProperty("continued");
    await expect(lastTurn(page).getByTestId("turn-status")).toHaveText("Интерфейс готов");
    await expect(preview(page).getByText(TITLE)).toBeVisible();
    await expect(
      page.getByTestId("agent-notice"),
      `${id}: no «server did not know this chat»`,
    ).toHaveCount(0);
    await expect(lastTurn(page)).not.toContainText("Продолжаю");
  },
);

kitTest(
  "[FX-02] after the repairs fail the fallback surface renders; Повторить re-sends the last prompt and its success takes the failure card off the page",
  async (page, id) => {
    await openAgentOf(page, id);
    await sendPrompt(page, `${PROMPT} #flaky`);
    await expect(lastTurn(page).getByTestId("turn-status")).toHaveText(
      "Не удалось построить интерфейс",
      { timeout: 20_000 },
    );
    await expect(lastTurn(page)).toContainText("попыток: 4");
    await expect(preview(page).getByText("Не удалось построить интерфейс").first()).toBeVisible();
    const retry = page.waitForRequest((r) => r.url().endsWith("/api/prompt"));
    await preview(page).getByRole("button", { name: "Повторить" }).click();
    expect((await retry).postDataJSON()).toMatchObject({ text: `${PROMPT} #flaky` });
    await expect(page.getByTestId("chat-turn")).toHaveCount(2);
    await expect(lastTurn(page).getByTestId("turn-status")).toHaveText("Интерфейс готов");
    await expect(preview(page).getByText(TITLE), id).toBeVisible();
    await expect(preview(page).getByText("Не удалось построить интерфейс"), id).toHaveCount(0);
    await expect(preview(page).getByRole("button", { name: "Повторить" })).toHaveCount(0);
    await page.getByRole("tab", { name: /^Модель данных/ }).click();
    await expect(
      page.getByTestId("data-model-block"),
      `${id}: only the form's surface is left`,
    ).toHaveCount(1);
    await expect(page.getByTestId("data-model-block")).not.toHaveAttribute(
      "data-surface-id",
      "agent-fallback",
    );
  },
);
