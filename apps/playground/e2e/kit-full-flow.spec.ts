import { dataModelEditor } from "../../../scripts/e2e/workspace.ts";
import { expect } from "@playwright/test";
import { watchConsole } from "../../../scripts/e2e/console.ts";
import { lastTurn, preview, PROMPT, sendPrompt } from "../../../scripts/e2e/agent.ts";
import { enterName, expectNameCleared, TITLE } from "./support/agent-kit.ts";
import { kitTest, openAgentOf } from "./support/kits.ts";

// P10 (DEC-033): one user journey through the whole stack, for EVERY kit: the /agent page → the real agent server
// process → the ACP agent (the deterministic e2e/agent/fake-agent.mjs) → validated UI → actions with the data model →
// updates, then a second prompt in the same chat and a new chat. The renderer is the workspace's (runtime +
// transport seam); only the action sink is the network (PG-16).

kitTest(
  "[P10-e2e-full-flow, PG-16] prompt → valid UI → typed data model → two actions → second prompt → new chat",
  async (page, id) => {
    const console = watchConsole(page);
    const health = await page.request.get("/api/health");
    expect(health.status()).toBe(200);
    expect(await health.json()).toMatchObject({ status: "ok", agentFound: true });

    await openAgentOf(page, id);
    await expect(page.getByText("Здесь появится интерфейс")).toBeVisible();
    const prompted = page.waitForResponse((response) => response.url().endsWith("/api/prompt"));
    await sendPrompt(page, PROMPT);
    const outcome = (await (await prompted).json()) as {
      chatId: string;
      status: string;
      fallback: boolean;
    };
    expect(outcome, id).toMatchObject({ status: "ok", fallback: false });
    await expect(preview(page).getByText(TITLE)).toBeVisible();
    await expect(page.getByText("Здесь появится интерфейс")).toHaveCount(0);

    // The user gives the form a name: the data model follows (Data model tab), before any request.
    await enterName(page, "Анна");
    await page.getByRole("tab", { name: /^Модель данных/ }).click();
    await expect(await dataModelEditor(page)).toHaveValue(/"name": "Анна"/);

    // First action: the event + the data model go to /action in the same chat; the reply patches the UI.
    const action = page.waitForRequest((request) => request.url().endsWith("/api/action"));
    await preview(page).getByRole("button", { name: "Отправить заявку" }).click();
    expect((await action).postDataJSON(), id).toMatchObject({
      chatId: outcome.chatId,
      surfaceId: "e2e-form",
      event: { name: "form.submit", context: { source: "e2e" } },
      dataModel: { form: { name: "Анна" } },
    });
    await expect(preview(page).getByText("Заявка принята: Анна")).toBeVisible();
    await expect(await dataModelEditor(page)).toHaveValue(/Заявка принята: Анна/);

    // Second action on the updated UI carries the new input.
    await enterName(page, "Борис");
    const second = page.waitForRequest((request) => request.url().endsWith("/api/action"));
    await preview(page).getByRole("button", { name: "Отправить заявку" }).click();
    expect((await second).postDataJSON()).toMatchObject({ dataModel: { form: { name: "Борис" } } });
    await expect(preview(page).getByText("Заявка принята: Борис")).toBeVisible();
    await page.getByRole("tab", { name: /^События/ }).click();
    await expect(page.getByTestId("event-name")).toHaveText([
      "form.submit → ok",
      "form.submit",
      "form.submit → ok",
      "form.submit",
      "prompt → ok",
    ]);

    // A second prompt in the same chat renders a fresh UI (createSurface → clean render).
    const again = page.waitForRequest((request) => request.url().endsWith("/api/prompt"));
    await sendPrompt(page, "Покажи форму ещё раз.");
    expect((await again).postDataJSON()).toMatchObject({ chatId: outcome.chatId });
    await expect(page.getByTestId("chat-turn")).toHaveCount(4);
    await expect(lastTurn(page).getByTestId("turn-status")).toHaveText("Интерфейс готов");
    await expectNameCleared(page, "Борис");

    // A new chat starts empty with another chat id.
    await page.getByRole("button", { name: "Новый чат" }).click();
    await expect(page.getByTestId("chat-turn")).toHaveCount(0);
    await expect(page.getByText("Здесь появится интерфейс")).toBeVisible();
    const fresh = page.waitForRequest((request) => request.url().endsWith("/api/prompt"));
    await sendPrompt(page, PROMPT);
    expect(((await fresh).postDataJSON() as { chatId: string }).chatId).not.toBe(outcome.chatId);
    await expect(preview(page).getByText(TITLE)).toBeVisible();
    console.expectClean();
  },
  120_000,
);
