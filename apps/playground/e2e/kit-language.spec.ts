import { expect, test, type Locator, type Page } from "@playwright/test";
import { lastTurn, preview, PROMPT, sendPrompt } from "../../../scripts/e2e/agent.ts";
import { kitIds, kitTest, openAgentOf, showKit } from "./support/kits.ts";
import { openFreshWorkspaceOf } from "./support/surfaces.ts";

// One language per view: the Agent and Integration pages are Russian from the tab labels to the empty states, the
// Russian counts have their plural forms, and a tab's count looks the same on every page.

const tabNames = async (page: Page) => {
  await expect(page.getByRole("tab").first()).toBeVisible();
  return (await page.getByRole("tab").allInnerTexts()).map((name) => name.replace(/\s*\d+$/, ""));
};
const demo = (page: Page) => page.getByTestId("integration-demo");

const ask = async (page: Page) => {
  await demo(page).getByRole("textbox").first().fill("Покажи форму заявки на карту");
  await demo(page)
    .getByRole("button", { name: /^Отправить/ })
    .first()
    .click();
};

kitTest(
  "[FX-04] the Agent page is Russian: the tab labels and the empty Events and Data model panels",
  async (page, id) => {
    await openAgentOf(page, id);
    expect(await tabNames(page), id).toEqual(["События", "Модель данных", "JSON"]);
    const panel = page.getByRole("tabpanel");
    await expect(panel.getByText("Событий пока нет")).toBeVisible();
    await expect(page.getByText("No events yet")).toHaveCount(0);
    await page.getByRole("tab", { name: /^Модель данных/ }).click();
    await expect(panel.getByText("Модели данных пока нет")).toBeVisible();
    await page.getByRole("tab", { name: "JSON" }).click();
    await expect(panel.getByText("Пока нет ответов сервера.")).toBeVisible();
  },
);

test("[FX-04, FX-05] an Integration page is Russian (its tab labels), and its request count has the Russian plural", async ({
  page,
}) => {
  for (const id of await kitIds(page)) {
    await showKit(page, id, "/integration");
    expect(await tabNames(page), id).toEqual(["Демо", "Код", "События", "Модель данных", "JSON"]);
    await page.getByRole("tab", { name: /^События/ }).click();
    const count = page.getByTestId("integration-event-count");
    await expect(count, `${id}: the page's own request for the models`).toHaveText("1 запрос");
    await page.getByRole("tab", { name: "Демо" }).click();
    await ask(page);
    await page.getByRole("tab", { name: /^События/ }).click();
    await expect(count, id).toHaveText("2 запроса");
  }
});

const pill = (count: Locator) =>
  count.first().evaluate((node) => {
    const style = getComputedStyle(node);
    return [
      style.backgroundColor,
      style.borderRadius,
      style.fontSize,
      style.fontFamily,
      style.paddingLeft,
      style.color,
    ].join(" | ");
  });

kitTest(
  "[FX-10] a tab's count is the same pill on the Workspace, the Agent page and an Integration page",
  async (page, id) => {
    await openFreshWorkspaceOf(page, id);
    const workspace = await pill(page.getByRole("tablist").last().getByTestId("tab-count"));
    await openAgentOf(page, id);
    await sendPrompt(page, PROMPT);
    await expect(lastTurn(page).getByTestId("turn-status")).toHaveText("Интерфейс готов");
    await expect(preview(page).getByText("Заявка на карту")).toBeVisible();
    const agentCounts = page.getByRole("tab", { name: "JSON" }).getByTestId("tab-count");
    await expect(agentCounts).toHaveText("1");
    expect(await pill(agentCounts), `${id}: Agent`).toBe(workspace);
    await showKit(page, id, "/integration");
    await ask(page);
    const events = page.getByRole("tab", { name: /^События/ }).getByTestId("tab-count");
    await expect(events).toHaveText(/^\d+$/);
    expect(await pill(events), `${id}: Integration`).toBe(workspace);
  },
);
