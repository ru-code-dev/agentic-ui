import { dataModelEditor, openBlock } from "../../../scripts/e2e/workspace.ts";
import { expect } from "@playwright/test";
import { lastTurn, preview, PROMPT, sendPrompt } from "../../../scripts/e2e/agent.ts";
import { watchConsole } from "../../../scripts/e2e/console.ts";
import { enterName, expectName, TITLE, tamper, trackVersion } from "./support/agent-kit.ts";
import { kitTest, openAgentOf } from "./support/kits.ts";
import { shellStyles } from "./support/shell-styles.ts";

// The Agent page of every kit, against the real agent server process on the deterministic fake ACP agent
// (e2e/agent/fake-agent.mjs answers in the catalog the request names; the tag in a prompt picks its scenario).

kitTest(
  "a prompt fills the preview, the Events and the Data model tabs; every request names the kit's catalog",
  async (page, id) => {
    const console = watchConsole(page);
    await openAgentOf(page, id);
    await expect(
      page.getByRole("navigation", { name: "Pages" }).getByRole("link", { name: "Agent" }),
    ).toHaveAttribute("aria-current", "page");
    const request = page.waitForRequest((r) => r.url().endsWith("/api/prompt"));
    const answer = page.waitForResponse((r) => r.url().endsWith("/api/prompt"));
    await sendPrompt(page, PROMPT);
    await expect(page.getByTestId("agent-working")).toBeVisible();
    await expect(lastTurn(page).getByTestId("turn-status")).toHaveText("Интерфейс готов");
    await expect(lastTurn(page)).toContainText("попыток: 1");
    await expect(lastTurn(page)).toContainText("Интерфейс готов.");
    await expect(page.getByTestId("agent-working")).toHaveCount(0);
    await expect(preview(page).getByText(TITLE)).toBeVisible();
    const sent = (await request).postDataJSON() as { catalogId: string; text: string };
    const reply = (await (await answer).json()) as {
      messages: { createSurface?: { catalogId: string } }[];
    };
    const created = reply.messages.flatMap((message) => message.createSurface ?? []);
    expect(sent.catalogId).toBe(created[0]?.catalogId);
    expect(sent.text).toBe(PROMPT.trim());
    await page.getByRole("tab", { name: /^События/ }).click();
    await expect(page.getByTestId("event-name")).toHaveText(["prompt → ok"]);
    await page.getByRole("tab", { name: /^Модель данных/ }).click();
    await expect(await dataModelEditor(page)).toHaveValue(/Заявка не отправлена/);
    console.expectClean();
  },
);

kitTest(
  "a button action goes to /action with the catalog and the data model, and the reply updates the same surface in place",
  async (page, id) => {
    await openAgentOf(page, id);
    await sendPrompt(page, PROMPT);
    await expect(preview(page).getByText(TITLE)).toBeVisible();
    await enterName(page, "Анна");
    const action = page.waitForRequest((r) => r.url().endsWith("/api/action"));
    await preview(page).getByRole("button", { name: "Отправить заявку" }).click();
    const body = (await action).postDataJSON() as { catalogId: string; chatId: string };
    expect(body).toMatchObject({
      surfaceId: "e2e-form",
      event: { name: "form.submit", context: { source: "e2e" } },
      dataModel: { form: { name: "Анна" } },
    });
    expect(body.catalogId).not.toBe("");
    await expect(preview(page).getByText("Заявка принята: Анна")).toBeVisible();
    await expect(preview(page).getByText(TITLE)).toHaveCount(1);
    await expectName(page, "Анна");
    await expect(lastTurn(page).getByTestId("turn-request")).toContainText("form.submit");
    await page.getByRole("tab", { name: /^События/ }).click();
    await expect(page.getByTestId("event-name")).toHaveText([
      "form.submit → ok",
      "form.submit",
      "prompt → ok",
    ]);
  },
);

kitTest(
  "the working message counts the time, Send is off, and Cancel stops the turn through /cancel",
  async (page, id) => {
    await openAgentOf(page, id);
    await sendPrompt(page, `${PROMPT} #hold`);
    const working = page.getByTestId("agent-working");
    await expect(working).toContainText("Агент строит интерфейс…");
    await expect(page.getByTestId("agent-elapsed")).toHaveText(/^[2-9] с$/, { timeout: 10_000 });
    await expect(page.getByRole("button", { name: "Отправить", exact: true })).toBeDisabled();
    const cancel = page.waitForResponse((r) => r.url().endsWith("/api/cancel"));
    await working.getByRole("button", { name: "Отменить" }).click();
    expect(await (await cancel).json()).toMatchObject({ cancelled: true });
    await expect(lastTurn(page).getByTestId("turn-status")).toHaveText("Отменено");
    await expect(working).toHaveCount(0);
  },
);

kitTest(
  "the server's repair attempt and its errors are shown while it works, never the invalid draft",
  async (page, id) => {
    await openAgentOf(page, id);
    await sendPrompt(page, `${PROMPT} #repair`);
    const progress = page.getByTestId("agent-progress");
    await expect(progress.locator("summary")).toHaveText(
      /^Попытка 1 не прошла проверку: \d+ (ошибка|ошибки|ошибок), исправляю \(2 из 4\)$/,
    );
    await expect(preview(page).getByText(TITLE)).toHaveCount(0);
    await expect(lastTurn(page).getByTestId("turn-status")).toHaveText("Интерфейс готов");
    await expect(lastTurn(page)).toContainText("попыток: 2");
    await expect(preview(page).getByText(TITLE)).toBeVisible();
  },
);

kitTest("an answer of another contract version is refused with both versions", async (page, id) => {
  const version = await trackVersion(page);
  await openAgentOf(page, id);
  await tamper(page, (reply) => ({ ...reply, contractVersion: "urn:other sha256:000000000000" }));
  await sendPrompt(page, PROMPT);
  const problem = lastTurn(page).getByTestId("turn-problem");
  await expect(problem).toHaveAttribute("data-kind", "contract");
  await expect(problem.getByTestId("problem-title"), id).toHaveText(
    `Версия контракта сервера urn:other sha256:000000000000 ≠ версии страницы ${version()} — обновите одну из сторон`,
  );
  await expect(preview(page).getByText(TITLE)).toHaveCount(0);
});

kitTest(
  "the model dropdown lists the server's models and applies the choice to the chat",
  async (page, id) => {
    await openAgentOf(page, id);
    const select = page.getByRole("combobox", { name: "Модель" });
    await expect(select).toHaveText("model-a");
    await select.click();
    await expect(page.getByRole("option")).toHaveText([
      /^model-aModel A \(test endpoint\)$/,
      "model-b",
    ]);
    const chosen = page.waitForResponse((r) => r.url().endsWith("/api/model"));
    await page.getByRole("option", { name: "model-b" }).click();
    const response = await chosen;
    const { chatId } = response.request().postDataJSON() as { chatId: string };
    expect(response.request().postDataJSON()).toMatchObject({ model: "model-b(openai)" });
    expect(await response.json()).toMatchObject({ model: "model-b(openai)" });
    await expect(select).toHaveText("model-b");
    const models = await page.request.get(`/api/models?chatId=${encodeURIComponent(chatId)}`);
    expect(await models.json()).toMatchObject({ current: "model-b(openai)" });
    await sendPrompt(page, PROMPT);
    await expect(lastTurn(page).getByTestId("turn-result")).toContainText("· model-b");
  },
);

kitTest("a new chat empties the history, the preview and the tabs", async (page, id) => {
  await openAgentOf(page, id);
  await sendPrompt(page, PROMPT);
  await expect(preview(page).getByText(TITLE)).toBeVisible();
  await page.getByRole("button", { name: "Новый чат" }).click();
  await expect(page.getByTestId("chat-turn")).toHaveCount(0);
  await expect(preview(page).getByText(TITLE)).toHaveCount(0);
});

kitTest(
  "the shell's own styles are the same before and after a turn drew the kit's surface",
  async (page, id) => {
    await openAgentOf(page, id);
    await page.reload();
    await expect(page.getByRole("combobox", { name: "Модель" })).toBeVisible({ timeout: 15_000 });
    const before = await shellStyles(page);
    await sendPrompt(page, PROMPT);
    await expect(preview(page).getByText(TITLE)).toBeVisible();
    expect(await shellStyles(page)).toEqual(before);
  },
);

kitTest(
  "the JSON tab shows exactly the answer each turn received from the server, whole and per turn",
  async (page, id) => {
    await openAgentOf(page, id);
    const first = page.waitForResponse((r) => r.url().endsWith("/api/prompt"));
    await sendPrompt(page, PROMPT);
    await expect(lastTurn(page).getByTestId("turn-status")).toHaveText("Интерфейс готов");
    await enterName(page, "Вера");
    const second = page.waitForResponse((r) => r.url().endsWith("/api/action"));
    await preview(page).getByRole("button", { name: "Отправить заявку" }).click();
    await expect(page.getByTestId("chat-turn")).toHaveCount(2);
    await expect(lastTurn(page).getByTestId("turn-status")).toHaveText("Интерфейс готов");
    await page.getByRole("tab", { name: /^JSON/ }).click();
    const answers = page.getByTestId("turn-answer");
    await expect(answers, id).toHaveCount(2);
    const shown = async (index: number) =>
      JSON.parse(
        (
          await (await openBlock(answers.nth(index))).getByTestId("highlighted-code").innerText()
        ).replaceAll(" ", " "),
      ) as unknown;
    expect(await shown(0), `${id}: turn 1`).toEqual(await (await first).json());
    expect(await shown(1), `${id}: turn 2`).toEqual(await (await second).json());
    await expect(answers.nth(0)).toContainText(`Ход 1 · ${PROMPT.trim()}`);
    await page.getByRole("button", { name: "Новый чат" }).click();
    await expect(page.getByTestId("turn-answer")).toHaveCount(0);
  },
);
