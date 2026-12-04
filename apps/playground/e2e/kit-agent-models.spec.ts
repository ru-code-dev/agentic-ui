import { expect, type Page } from "@playwright/test";
import { lastTurn, PROMPT, sendPrompt } from "../../../scripts/e2e/agent.ts";
import { send, status } from "./support/agent-kit.ts";
import { kitTest, openAgentOf } from "./support/kits.ts";

// The model selector of the Agent page of EVERY kit (the server's models are the fake agent's two).

const select = (page: Page) => page.getByRole("combobox", { name: "Модель" });
const composer = (page: Page) => page.getByRole("textbox", { name: "Данные и инструкция" });

async function choose(page: Page, name: string): Promise<void> {
  await select(page).click();
  await page.getByRole("option", { name }).click();
}

kitTest(
  "[A3-17] after a failed /model in a new chat the dropdown and turns show the server's model",
  async (page, id) => {
    await openAgentOf(page, id);
    await choose(page, "model-b");
    await expect(select(page)).toHaveText("model-b");
    await page.route("**/api/model", (route) => route.abort("connectionrefused"));
    await page.getByRole("button", { name: "Новый чат" }).click();
    await expect(page.getByTestId("model-error"), id).toBeVisible();
    await expect(select(page)).toHaveText("model-a");
    await sendPrompt(page, PROMPT);
    await expect(status(page)).toHaveText("Интерфейс готов");
    await expect(lastTurn(page).getByTestId("turn-result")).not.toContainText("model-b");
    await expect(lastTurn(page).getByTestId("turn-result")).toContainText("model-a");
  },
);

kitTest("[A3-17] a prompt is never sent before POST /model is answered", async (page, id) => {
  await openAgentOf(page, id);
  let release!: () => void;
  const released = new Promise<void>((done) => (release = done));
  const order: string[] = [];
  await page.route("**/api/model", async (route) => {
    order.push("model:request");
    await released;
    order.push("model:answered");
    await route.continue();
  });
  page.on("request", (request) => {
    if (request.url().endsWith("/api/prompt")) order.push("prompt:request");
  });
  await choose(page, "model-b");
  await composer(page).fill(PROMPT);
  await expect(send(page)).toBeDisabled();
  release();
  await expect(send(page), id).toBeEnabled();
  await send(page).click();
  await expect(status(page)).toHaveText("Интерфейс готов");
  expect(order).toEqual(["model:request", "model:answered", "prompt:request"]);
  await expect(lastTurn(page).getByTestId("turn-result")).toContainText("model-b");
});

kitTest(
  "[A4-16] a POST /model that never answers times out: the lock clears and the error is shown",
  async (page, id) => {
    await openAgentOf(page, id);
    await page.route("**/api/model", () => {});
    await choose(page, "model-b");
    await expect(send(page)).toBeDisabled();
    await expect(page.getByText(/Модель не изменена/), id).toBeVisible({ timeout: 25_000 });
    await composer(page).fill(PROMPT);
    await expect(send(page)).toBeEnabled();
  },
  120_000,
);

kitTest(
  "[A4-19] leaving /agent and coming back while POST /model runs keeps the lock",
  async (page, id) => {
    await openAgentOf(page, id);
    let release: (() => void) | undefined;
    await page.route("**/api/model", (route) => {
      release = () => void route.continue();
    });
    await choose(page, "model-b");
    await page.getByRole("navigation", { name: "Pages" }).getByRole("link").first().click();
    await page.goBack();
    await composer(page).fill(PROMPT);
    await expect(send(page), id).toBeDisabled();
    release?.();
    await expect(send(page)).toBeEnabled();
    await expect(select(page)).toHaveText(/model-b/);
  },
);

kitTest(
  "[SV-C25] a model change the server refuses keeps the model and shows the reason",
  async (page, id) => {
    await openAgentOf(page, id);
    const before = await select(page).textContent();
    await page.route("**/api/model", (route) =>
      route.fulfill({
        status: 400,
        json: { error: "unknown_model", message: "no such model" },
      }),
    );
    await select(page).click();
    await page.getByRole("option").last().click();
    await expect(page.getByTestId("model-error"), id).toHaveText(
      "Модель не изменена: 400 no such model",
    );
    await expect(select(page)).toHaveText(before ?? "");
  },
);
