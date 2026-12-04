import { dataModelEditor } from "../../../scripts/e2e/workspace.ts";
import { expect, type Page } from "@playwright/test";
import { lastTurn, preview, PROMPT, sendPrompt } from "../../../scripts/e2e/agent.ts";
import { expectName, send, status, TITLE, working } from "./support/agent-kit.ts";
import { kitTest, openAgentOf } from "./support/kits.ts";

// The composer, the panels and the timer of the Agent page of EVERY kit, by real interaction.

const composer = (page: Page) => page.getByRole("textbox", { name: "Данные и инструкция" });

kitTest(
  "[PR-03, P8-agent-page] composer: empty prompt cannot be sent, Пример fills it, Shift+Enter inserts a new line, Enter sends once",
  async (page, id) => {
    await openAgentOf(page, id);
    await expect(send(page)).toBeDisabled();
    await composer(page).fill("   \n  ");
    await expect(send(page)).toBeDisabled();
    await page.getByRole("button", { name: "Пример" }).click();
    await expect(composer(page), id).toHaveValue(/итоговой суммой/);
    const before = await composer(page).inputValue();
    await composer(page).press("ControlOrMeta+End");
    await composer(page).press("Shift+Enter");
    await expect(composer(page)).toHaveValue(`${before}\n`);
    await expect(page.getByTestId("chat-turn")).toHaveCount(0);
    const prompts: string[] = [];
    page.on("request", (request) => {
      if (request.url().endsWith("/api/prompt")) prompts.push(request.url());
    });
    await composer(page).press("Enter");
    await expect(working(page)).toBeVisible();
    await expect(composer(page)).toHaveValue("");
    await expect(send(page)).toBeDisabled();
    await expect(status(page)).toHaveText("Интерфейс готов");
    expect(prompts, id).toHaveLength(1);
  },
);

kitTest(
  "[PR-03, P8-agent-page] a double click on Отправить sends one request",
  async (page, id) => {
    await openAgentOf(page, id);
    const prompts: string[] = [];
    page.on("request", (request) => {
      if (request.url().endsWith("/api/prompt")) prompts.push(request.url());
    });
    await composer(page).fill(PROMPT);
    await send(page).dblclick();
    await expect(status(page), id).toHaveText("Интерфейс готов");
    expect(prompts).toHaveLength(1);
    await expect(page.getByTestId("chat-turn")).toHaveCount(1);
  },
);

kitTest(
  "[PR-03, PG-10] the Data model tab applies an edit to the agent's UI; Events Clear empties the log",
  async (page, id) => {
    await openAgentOf(page, id);
    await sendPrompt(page, PROMPT);
    await expect(preview(page).getByText(TITLE)).toBeVisible();
    await page.getByRole("tab", { name: /^Модель данных/ }).click();
    await (
      await dataModelEditor(page)
    ).fill('{"form":{"name":"Борис"},"result":"Заявка не отправлена"}');
    await page.getByRole("button", { name: "Применить" }).click();
    await expectName(page, "Борис");
    const action = page.waitForRequest((request) => request.url().endsWith("/api/action"));
    await preview(page).getByRole("button", { name: "Отправить заявку" }).click();
    expect((await action).postDataJSON(), id).toMatchObject({
      dataModel: { form: { name: "Борис" } },
    });
    await expect(preview(page).getByText("Заявка принята: Борис")).toBeVisible();
    await page.getByRole("tab", { name: /^События/ }).click();
    await expect(page.getByTestId("event-name")).not.toHaveCount(0);
    await page.getByRole("button", { name: "Очистить" }).click();
    await expect(page.getByTestId("event-name")).toHaveCount(0);
  },
);

kitTest(
  "[SV-C20, PR-03] the working timer runs past a minute and Cancel shows Отменяю… then Отменено",
  async (page, id) => {
    await page.clock.install();
    await openAgentOf(page, id);
    await sendPrompt(page, `${PROMPT} #hold`);
    await expect(working(page)).toBeVisible();
    await page.clock.fastForward("01:05");
    await expect(page.getByTestId("agent-elapsed"), id).toHaveText(/^1 мин 0[5-9] с$/);
    await expect(page.getByRole("button", { name: "Пример" })).toBeDisabled();
    await page.clock.resume();
    await page.getByRole("button", { name: "Отменить" }).click();
    await expect(working(page)).toContainText("Отменяю…");
    await expect(working(page)).toHaveCount(0, { timeout: 10_000 });
    await expect(lastTurn(page).getByTestId("turn-status")).toHaveText("Отменено");
    await composer(page).fill(PROMPT);
    await expect(send(page)).toBeEnabled();
  },
);
