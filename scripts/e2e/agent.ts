import { expect, type Page } from "@playwright/test";

/** Opens /agent, waits for the model list of the agent server, and starts a fresh chat (the browser keeps the last one). */
export async function openAgent(page: Page): Promise<void> {
  await page.goto("/agent");
  await expect(page.getByRole("combobox", { name: "Модель" })).toBeVisible();
  await expect(page.getByTestId("agent-chat")).toHaveAttribute("data-restored", "true");
  if ((await page.getByTestId("chat-turn").count()) === 0) return;
  await page.getByRole("button", { name: "Новый чат" }).click();
  await expect(page.getByTestId("chat-turn")).toHaveCount(0);
}

/** Types the paste + instruction and sends it with the button. */
export async function sendPrompt(page: Page, text: string): Promise<void> {
  await page.getByRole("textbox", { name: "Данные и инструкция" }).fill(text);
  await page.getByRole("button", { name: "Отправить", exact: true }).click();
}

export const lastTurn = (page: Page) => page.getByTestId("chat-turn").last();
/** The Agent page's preview: the device frame's `/preview` document. */
export const preview = (page: Page) => page.frameLocator("[data-testid=device-frame]");

export const PROMPT = "Имя,Карта\nАнна,Дебетовая\n\nПокажи форму заявки на карту.";
