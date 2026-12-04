import { expect } from "@playwright/test";
import { lastTurn, sendPrompt } from "../../../scripts/e2e/agent.ts";
import { tamper } from "./support/agent-kit.ts";
import { kitTest, openAgentOf } from "./support/kits.ts";

/** The assistant's text bubble shows the model's Markdown as formatted text; the user's bubble stays plain text. */

const REPLY = [
  "Готово: **4 человека**, *без* пропусков, поле `client.message`.",
  "",
  "- первый пункт",
  "- второй пункт",
  "",
  "строка раз",
  "строка два",
  "",
  "[документация](https://example.com/docs) и [ловушка](javascript:alert(1))",
  "",
  '<b id="raw">сырой html</b> <img src="https://example.com/p.png" alt="картинка">',
].join("\n");

kitTest(
  "the assistant's bubble renders Markdown without raw HTML, the user's bubble stays plain text",
  async (page, id) => {
    await openAgentOf(page, id);
    await tamper(page, (reply) => ({ ...reply, text: REPLY }));
    await sendPrompt(page, "Покажи форму **жирным**");
    const bubble = lastTurn(page).locator('[data-role="assistant"]');
    await expect(bubble.locator("strong")).toHaveText("4 человека");
    await expect(bubble.locator("em")).toHaveText("без");
    await expect(bubble.locator("code").first()).toHaveText("client.message");
    await expect(bubble.locator("li")).toHaveText(["первый пункт", "второй пункт"]);
    await expect(bubble.locator("br")).toHaveCount(1);
    await expect(bubble.getByRole("link", { name: "документация" })).toHaveAttribute(
      "href",
      "https://example.com/docs",
    );
    await expect(bubble.getByRole("link", { name: "документация" })).toHaveAttribute(
      "rel",
      /noopener/,
    );
    const trap = bubble.getByText("ловушка");
    await expect(trap, `${id}: a javascript: link is no link`).not.toHaveAttribute(
      "href",
      /javascript/i,
    );
    await expect(bubble.locator("#raw"), `${id}: raw HTML is shown as text`).toHaveCount(0);
    await expect(bubble).toContainText('<b id="raw">сырой html</b>');
    await expect(bubble.locator("img"), `${id}: no image from the model's text`).toHaveCount(0);
    const mine = lastTurn(page).getByTestId("turn-request");
    await expect(mine).toContainText("**жирным**");
    await expect(mine.locator("strong")).toHaveCount(0);
  },
);
