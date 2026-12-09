import { dataModelEditor, openBlock } from "../../../scripts/e2e/workspace.ts";
import { expect, test, type Page } from "@playwright/test";
import { lastTurn, preview, PROMPT, sendPrompt } from "../../../scripts/e2e/agent.ts";
import { TITLE } from "./support/agent-kit.ts";
import { kitTest, openAgentOf, showKit } from "./support/kits.ts";

// A user's walk through the playground, for every kit (B4c): the Agent page end to end, the device frame, and every
// Integration page in both modes. Content comes from the page and the kit's settings.

const INTEGRATION_REQUEST = "Покажи форму заявки на карту";
const demo = (page: Page) => page.getByTestId("integration-demo");
const tab = (page: Page, name: RegExp | string) => page.getByRole("tab", { name });

kitTest(
  "Agent page: a slow turn counts the time and Cancel stops it; a repair shows its attempt; a failure is a problem card and Повторить asks again; the model selector lists the server's models; Events and Data model fill after a turn",
  async (page, id) => {
    await openAgentOf(page, id);
    await sendPrompt(page, `${PROMPT} #hold`);
    const working = page.getByTestId("agent-working");
    await expect(page.getByTestId("agent-elapsed"), id).toHaveText(/^[2-9] с$/, {
      timeout: 10_000,
    });
    await working.getByRole("button", { name: "Отменить" }).click();
    await expect(lastTurn(page).getByTestId("turn-status"), id).toHaveText("Отменено");
    await page.getByRole("button", { name: "Новый чат" }).click();
    await sendPrompt(page, `${PROMPT} #repair`);
    await expect(page.getByTestId("agent-progress").locator("summary"), id).toHaveText(
      /^Попытка 1 не прошла проверку/,
      { timeout: 20_000 },
    );
    await expect(lastTurn(page).getByTestId("turn-status")).toHaveText("Интерфейс готов");
    await expect(lastTurn(page)).toContainText("попыток: 2");
    await page.route("**/api/prompt", (route) =>
      route.fulfill({
        status: 503,
        json: { error: "unavailable", message: "сервис временно недоступен" },
      }),
    );
    await sendPrompt(page, PROMPT);
    const problem = lastTurn(page).getByTestId("turn-problem");
    await expect(problem.getByTestId("problem-title"), id).toHaveText("сервис временно недоступен");
    await expect(problem.getByTestId("problem-status")).toHaveText("503");
    await page.unroute("**/api/prompt");
    await lastTurn(page).getByRole("button", { name: "Повторить" }).click();
    await expect(lastTurn(page).getByTestId("turn-status"), id).toHaveText("Интерфейс готов");
    await expect(preview(page).getByText(TITLE)).toBeVisible();
    const select = page.getByRole("combobox", { name: "Модель" });
    await select.click();
    await expect(page.getByRole("option"), id).toHaveCount(2);
    await page.keyboard.press("Escape");
    await tab(page, /^События/).click();
    await expect(page.getByTestId("event-name").first(), id).toHaveText("prompt → ok");
    await tab(page, /^Модель данных/).click();
    await expect(await dataModelEditor(page), id).toHaveValue(/form/);
  },
  120_000,
);

kitTest("Workspace: the device select changes the frame", async (page, id) => {
  await showKit(page, id, "/");
  const viewport = page.getByTestId("device-viewport");
  await expect(page.getByTestId("device-frame")).toBeVisible();
  for (const [option, width] of [
    [/^iPad\s*768×1024/, "768"],
    [/^iPhone SE\s*375×667/, "375"],
  ] as const) {
    await page.getByRole("combobox", { name: "Device" }).click();
    await page.getByRole("option", { name: option }).click();
    await expect(viewport, id).toHaveAttribute("data-width", width);
    await expect
      .poll(() => page.getByTestId("device-frame").evaluate((node) => node.clientWidth), {
        message: id,
      })
      .toBe(Number(width));
  }
});

/** The pages of the kit's Integration menu. */
async function integrationPages(page: Page): Promise<string[]> {
  const links = page.locator('nav[aria-label="Интеграция"] a');
  await expect(links.first()).toBeVisible();
  return links.evaluateAll((nodes) => nodes.map((node) => node.getAttribute("href") ?? ""));
}

for (const mode of ["Scripted", "Live"] as const)
  kitTest(
    `every Integration page works in ${mode}: a request gets a 200 reply in Events, the Data model tab fills, the JSON tab shows the server's answers`,
    async (page, id) => {
      await showKit(page, id, "/integration");
      for (const href of await integrationPages(page))
        await test.step(`${id} ${href} ${mode}`, async () => {
          await page.goto(href);
          await page.getByRole("radio", { name: mode }).click();
          await expect(demo(page)).toHaveAttribute("data-mode", mode.toLowerCase());
          const form = demo(page).locator("form").first();
          await form.getByRole("textbox").first().fill(INTEGRATION_REQUEST);
          const send = form.locator('button[type="submit"]').first();
          await expect(send).toBeEnabled({ timeout: 30_000 });
          await send.click();
          await tab(page, /^События/).click();
          const events = page.locator('[data-testid="integration-event"]');
          await expect(events.first()).toBeVisible({ timeout: 30_000 });
          await expect(events.first().getByTestId("integration-event-status")).toHaveText("200", {
            timeout: 30_000,
          });
          const requests = await events.evaluateAll((nodes) =>
            nodes.map((node) => node.getAttribute("data-request")),
          );
          await tab(page, "JSON").click();
          if (requests.includes("POST /prompt")) {
            await openBlock(page.getByTestId("integration-answer").first());
            await expect(page.getByTestId("integration-json")).toContainText("contractVersion");
          } else await expect(page.getByText("Ответов пока нет")).toBeVisible();
          await tab(page, /^Модель данных/).click();
          await expect(page.getByTestId("integration-data-model").first()).toBeVisible();
        });
    },
    240_000,
  );
