import { expect, test, type Locator, type Page } from "@playwright/test";
import { lastTurn, PROMPT, sendPrompt } from "../../../scripts/e2e/agent.ts";
import { kitIds, kitTest, openAgentOf, showKit } from "./support/kits.ts";

/**
 * How the playground's chats read, in every kit: the user's bubbles on the right, the assistant's on the left; the
 * shown chat marked in «Чаты»; a notice that the server got the chat again stays in view; a host chat keeps its
 * input on screen, follows its newest message and draws each surface as a card.
 */

const TRANSPARENT = "rgba(0, 0, 0, 0)";
const EDGE_PX = 24;

const style = (locator: Locator, property: string) =>
  locator.evaluate((node, name) => getComputedStyle(node).getPropertyValue(name), property);
const box = async (locator: Locator) => {
  const found = await locator.boundingBox();
  if (found === null) throw new Error("not laid out");
  return found;
};

/** `user` hugs the right edge of `area`, `assistant` the left one, and they look different. */
async function expectSides(area: Locator, user: Locator, assistant: Locator, label: string) {
  const [frame, mine, theirs] = await Promise.all([box(area), box(user), box(assistant)]);
  expect(frame.x + frame.width - (mine.x + mine.width), `${label}: user on the right`).toBeLessThan(
    EDGE_PX,
  );
  expect(mine.x - frame.x, `${label}: the user's bubble does not span the chat`).toBeGreaterThan(
    EDGE_PX * 2,
  );
  expect(theirs.x - frame.x, `${label}: assistant on the left`).toBeLessThan(EDGE_PX);
  const [mineBg, theirsBg] = [
    await style(user, "background-color"),
    await style(assistant, "background-color"),
  ];
  expect(mineBg, `${label}: the user's bubble has a fill`).not.toBe(TRANSPARENT);
  expect(theirsBg, `${label}: the assistant's bubble has a fill`).not.toBe(TRANSPARENT);
  expect(mineBg, `${label}: the two roles look different`).not.toBe(theirsBg);
}

kitTest(
  "Agent chat: user bubbles right, agent bubbles left; the shown chat is marked in «Чаты»; a lost-chat notice stays in view",
  async (page, id) => {
    await openAgentOf(page, id);
    await sendPrompt(page, PROMPT);
    await expect(lastTurn(page).getByTestId("turn-status")).toHaveText("Интерфейс готов");
    await expectSides(
      page.getByTestId("chat-history"),
      lastTurn(page).getByTestId("turn-request"),
      lastTurn(page).locator('[data-role="assistant"]'),
      id,
    );

    await page.getByRole("button", { name: "Новый чат" }).click();
    await sendPrompt(page, "Покажи другую форму");
    await expect(lastTurn(page).getByTestId("turn-status")).toHaveText("Интерфейс готов");
    await page.getByRole("button", { name: "Чаты" }).click();
    const rows = page.getByTestId("chat-list-item");
    await expect(rows).toHaveCount(2);
    await expect(rows.nth(0)).toHaveAttribute("aria-current", "true");
    const [current, other] = [
      await style(rows.nth(0), "background-color"),
      await style(rows.nth(1), "background-color"),
    ];
    expect(current, `${id}: the shown chat is highlighted`).not.toBe(TRANSPARENT);
    expect(current, `${id}: and differs from the others`).not.toBe(other);
    await page.getByRole("button", { name: "Чаты" }).click();

    let lost = true;
    await page.route("**/api/prompt", async (route) => {
      if (!lost) return route.continue();
      lost = false;
      return route.fulfill({ status: 409, json: { error: "unknown_chat", message: "resend" } });
    });
    for (let i = 0; i < 3; i += 1) {
      await sendPrompt(page, `${PROMPT}\n`.repeat(3) + i);
      await expect(page.getByTestId("turn-status")).toHaveCount(i + 2);
    }
    const notice = page.getByTestId("agent-notice");
    await expect(notice).toHaveAttribute("data-tone", "info");
    await expect(
      notice,
      `${id}: the notice is seen while the chat follows its end`,
    ).toBeInViewport();
    await expect(lastTurn(page).getByTestId("turn-status")).toBeInViewport();
  },
);

const frame = (page: Page) => page.getByTestId("integration-demo").getByTestId("host-chat");

/** The kit's Integration pages that are host chats. */
async function hostChatPages(page: Page, id: string): Promise<string[]> {
  await showKit(page, id, "/integration");
  const links = page.locator('nav[aria-label="Интеграция"] a');
  await expect(links.first()).toBeVisible();
  const pages: string[] = [];
  for (const href of await links.evaluateAll((nodes) =>
    nodes.map((node) => node.getAttribute("href") ?? ""),
  )) {
    await page.goto(href);
    await expect(page.getByTestId("integration-demo")).toBeVisible();
    if ((await frame(page).count()) > 0) pages.push(href);
  }
  return pages;
}

test("host chat: bubbles per role, surfaces as cards, the input stays on screen and the newest message in view", async ({
  page,
}) => {
  test.setTimeout(120_000);
  const input = () => frame(page).getByRole("textbox", { name: "Сообщение хосту" });
  for (const id of await kitIds(page))
    for (const href of await hostChatPages(page, id)) {
      const label = `${id} ${href}`;
      await page.goto(href);
      await expect(frame(page)).toHaveAttribute("data-restored", "true");
      for (let i = 0; i < 6; i += 1) {
        await input().fill(`покажи карточку ${i}`);
        await frame(page).getByRole("button", { name: "Отправить хосту" }).click();
        await expect(frame(page).getByTestId("host-busy")).toHaveCount(0, { timeout: 30_000 });
      }
      const messages = frame(page).getByTestId("host-messages");
      const user = messages.locator('[data-testid="host-message"][data-role="user"]');
      const assistant = messages.locator('[data-testid="host-message"][data-role="assistant"]');
      await expect(user).toHaveCount(6);
      await expectSides(messages, user.last(), assistant.last(), label);
      await expect(input(), `${label}: the input stays on screen`).toBeInViewport();
      await expect(assistant.last(), `${label}: the newest reply is in view`).toBeInViewport();
      const card = messages
        .locator(
          ':scope > :not([data-testid="host-message"], [data-testid="host-busy"], [role="alert"], [data-chat-end])',
        )
        .first();
      expect(await style(card, "display"), `${label}: a surface draws a box`).toBe("block");
      expect(await style(card, "border-top-width"), `${label}: a surface is a card`).toBe("1px");
    }
});
