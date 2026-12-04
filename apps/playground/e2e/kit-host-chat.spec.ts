import { expect, test, type Page } from "@playwright/test";
import { kitIds, showKit } from "./support/kits.ts";

// The own-chat pages of every kit: Enter sends, Shift+Enter inserts a line; the scripted confirmation of a chat
// without a store is a card of its own, with a store it updates the first card in place.

const frameOf = (page: Page) => page.getByTestId("integration-demo").getByTestId("host-chat");

/** The host-chat pages of the kit's Integration menu: title and target. */
async function hostChats(page: Page, id: string) {
  await showKit(page, id, "/integration");
  const links = page.locator('nav[aria-label="Интеграция"] a');
  await expect(links.first()).toBeVisible();
  const menu = await links.evaluateAll((nodes) =>
    nodes.map((node) => ({
      title: (node.textContent ?? "").trim(),
      href: node.getAttribute("href") ?? "",
    })),
  );
  const chats: typeof menu = [];
  for (const entry of menu) {
    await page.goto(entry.href);
    await expect(page.getByTestId("integration-demo")).toBeVisible();
    if ((await frameOf(page).count()) > 0) chats.push(entry);
  }
  return chats;
}

test("[PR-03] every own chat: Enter sends the message, Shift+Enter inserts a new line", async ({
  page,
}) => {
  test.setTimeout(120_000);
  for (const id of await kitIds(page))
    for (const { href } of await hostChats(page, id)) {
      await page.goto(href);
      const frame = frameOf(page);
      await expect(frame).toHaveAttribute("data-restored", "true");
      const input = frame.getByRole("textbox", { name: "Сообщение хосту" });
      await input.fill("первая строка");
      await input.press("Shift+Enter");
      await input.pressSequentially("вторая строка");
      await expect(input, `${id} ${href}`).toHaveValue("первая строка\nвторая строка");
      await expect(frame.locator('[data-testid="host-message"][data-role="user"]')).toHaveCount(0);
      await input.press("Enter");
      await expect(input).toHaveValue("");
      const sent = frame.locator('[data-testid="host-message"][data-role="user"]');
      await expect(sent).toHaveCount(1);
      await expect(sent.first()).toHaveText("первая строка\nвторая строка");
      await expect(frame.getByTestId("host-busy")).toHaveCount(0);
    }
});

test("[PR-03] a chat without a store shows the confirmation as a new card; the chat with a store updates the first one", async ({
  page,
}) => {
  test.setTimeout(120_000);
  for (const id of await kitIds(page))
    for (const { title, href } of await hostChats(page, id)) {
      const label = `${id} ${title}`;
      await page.goto(href);
      const frame = frameOf(page);
      await expect(frame).toHaveAttribute("data-restored", "true");
      await frame.getByRole("textbox", { name: "Сообщение хосту" }).fill("покажи карточку");
      await frame.getByRole("button", { name: "Отправить хосту" }).click();
      const cards = frame.getByTestId("host-messages").getByRole("button", { name: "Подтвердить" });
      await expect(cards, label).toHaveCount(1);
      await expect(frame.getByText("Ожидает подтверждения")).toBeVisible();
      await cards.click();
      await expect(frame.getByText("Запрос подтверждён.")).toBeVisible();
      await expect(frame.getByTestId("host-busy")).toHaveCount(0);
      await expect(frame.getByRole("alert"), `${label}: no error`).toHaveCount(0);
      await expect(frame.getByText("Подтверждено", { exact: true }), label).toBeVisible();
      if (title.includes("store")) {
        await expect(frame.getByText("Ожидает подтверждения"), label).toHaveCount(0);
        await expect(cards).toHaveCount(1);
      } else {
        await expect(frame.getByText("Ожидает подтверждения"), label).toBeVisible();
        await expect(cards).toHaveCount(1);
      }
    }
});
