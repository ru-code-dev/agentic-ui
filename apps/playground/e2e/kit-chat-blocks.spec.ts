import { expect, type Locator, type Page } from "@playwright/test";
import { lastTurn, preview, PROMPT, sendPrompt } from "../../../scripts/e2e/agent.ts";
import { dataModelEditor } from "../../../scripts/e2e/workspace.ts";
import { kitTest, openAgentOf, showKit } from "./support/kits.ts";

// Events, Data model and JSON of every chat: each entry a block, closed until clicked, with a copy button.

const clipboard = (page: Page) => page.evaluate(() => navigator.clipboard.readText());

/** The block is closed (nothing of its body is built), opens on a click on its header, and its copy button copies `text`. */
async function expectBlock(page: Page, block: Locator, body: Locator, label: string) {
  const header = block.locator("button[aria-expanded]").first();
  await expect(header, `${label}: closed by default`).toHaveAttribute("aria-expanded", "false");
  await expect(body, `${label}: closed body is not built`).toHaveCount(0);
  await header.click();
  await expect(header, `${label}: opens on a click`).toHaveAttribute("aria-expanded", "true");
  await expect(body.first(), label).toBeVisible();
  await block.getByRole("button", { name: /^(Copy|Копировать)$/ }).click();
  return clipboard(page);
}

kitTest(
  "[PR-03] Agent page: the Events, Data model and JSON entries are blocks, closed by default, opened on click, each with a copy button",
  async (page, id) => {
    await openAgentOf(page, id);
    await sendPrompt(page, PROMPT);
    await expect(lastTurn(page).getByTestId("turn-status")).toHaveText("Интерфейс готов");
    await expect(preview(page).locator("body *").first()).toBeAttached();

    await page.getByRole("tab", { name: /^События/ }).click();
    const event = page.getByTestId("event-row").first();
    const eventCopy = await expectBlock(
      page,
      event,
      event.getByTestId("highlighted-code"),
      `${id} event`,
    );
    expect(JSON.parse(eventCopy), `${id}: the copied event`).toMatchObject({ name: "prompt → ok" });

    await page.getByRole("tab", { name: /^Модель данных/ }).click();
    const model = page.getByTestId("data-model-block").first();
    const modelCopy = await expectBlock(
      page,
      model,
      model.getByTestId("data-model-editor"),
      `${id} model`,
    );
    expect(JSON.parse(modelCopy), `${id}: the copied data model`).toEqual(
      JSON.parse(await (await dataModelEditor(page)).inputValue()),
    );

    await page.getByRole("tab", { name: /^JSON/ }).click();
    const answer = page.getByTestId("turn-answer").first();
    const answerCopy = await expectBlock(
      page,
      answer,
      answer.getByTestId("highlighted-code"),
      `${id} answer`,
    );
    expect(JSON.parse(answerCopy), `${id}: the copied answer is the server's`).toMatchObject({
      status: "ok",
    });
  },
);

kitTest(
  "[PR-03] every host-chat page, Scripted: Events, Data model and JSON entries are blocks with a copy button",
  async (page, id) => {
    await showKit(page, id, "/integration");
    const links = page.locator('nav[aria-label="Интеграция"] a');
    await expect(links.first()).toBeVisible();
    const hrefs = await links.evaluateAll((nodes) =>
      nodes.map((n) => n.getAttribute("href") ?? ""),
    );
    let chats = 0;
    for (const href of hrefs) {
      await page.goto(href);
      await expect(page.getByTestId("integration-demo")).toBeVisible();
      const frame = page.getByTestId("integration-demo").getByTestId("host-chat");
      if ((await frame.count()) === 0) continue;
      chats += 1;
      const label = `${id} ${href}`;
      await expect(frame).toHaveAttribute("data-restored", "true");
      await frame.getByRole("textbox", { name: "Сообщение хосту" }).fill("покажи карточку");
      await frame.getByRole("button", { name: "Отправить хосту" }).click();
      await expect(frame.getByTestId("host-busy")).toHaveCount(0);
      await expect(frame.getByTestId("host-messages").getByRole("button").first()).toBeVisible();

      await page.getByRole("tab", { name: /^События/ }).click();
      const call = page.locator('[data-testid="integration-event"][data-request="POST /prompt"]');
      const sent = await expectBlock(
        page,
        call,
        call.getByTestId("highlighted-code"),
        `${label} event`,
      );
      expect(JSON.parse(sent), label).toMatchObject({ request: "POST /prompt", status: 200 });

      await page.getByRole("tab", { name: /^Модель данных/ }).click();
      const model = page.getByTestId("integration-data-model").first();
      const copied = await expectBlock(
        page,
        model,
        model.getByTestId("highlighted-code"),
        `${label} model`,
      );
      expect(JSON.parse(copied), `${label}: a data model`).toBeTruthy();

      await page.getByRole("tab", { name: "JSON" }).click();
      const answer = page.getByTestId("integration-answer").first();
      const text = await expectBlock(
        page,
        answer,
        answer.getByTestId("highlighted-code"),
        `${label} answer`,
      );
      expect(JSON.parse(text), label).toHaveProperty("contractVersion");
    }
    expect(chats, `${id}: host-chat pages`).toBeGreaterThan(0);
  },
  120_000,
);
