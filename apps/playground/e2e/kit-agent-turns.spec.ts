import { expect, type Page } from "@playwright/test";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { lastTurn, preview, PROMPT, sendPrompt } from "../../../scripts/e2e/agent.ts";
import { problem, running, status, TITLE, trackVersion, working } from "./support/agent-kit.ts";
import { kitTest, openAgentOf } from "./support/kits.ts";

// Turns of the Agent page of EVERY kit that run long, stall or fail: Cancel, progress polls, a proxy's 504.

const cancelButton = (page: Page) => page.getByRole("button", { name: "Отменить" });
const progress = (page: Page) => page.getByTestId("agent-progress");

kitTest(
  "[A3-16] Cancel gets the user out of a turn whose request never answers when /cancel fails",
  async (page, id) => {
    await openAgentOf(page, id);
    await page.route("**/api/prompt", () => {});
    await page.route("**/api/cancel", (route) => route.abort("connectionrefused"));
    await sendPrompt(page, PROMPT);
    await expect(working(page)).toBeVisible();
    await cancelButton(page).click();
    await expect(cancelButton(page), id).toBeEnabled();
    await expect(page.getByTestId("cancel-unconfirmed")).toBeVisible();
    await cancelButton(page).click();
    await expect(working(page)).toHaveCount(0, { timeout: 10_000 });
    await expect(status(page)).toHaveText("Отменено");
    await expect(page.getByRole("button", { name: "Новый чат" })).toBeEnabled();
  },
);

kitTest(
  "[A3-20] a /cancel that fails on the network re-enables Cancel, no stuck «Отменяю…»",
  async (page, id) => {
    await openAgentOf(page, id);
    await page.route("**/api/cancel", (route) => route.abort("connectionrefused"));
    await sendPrompt(page, `${PROMPT} #hold`);
    await cancelButton(page).click();
    await expect(cancelButton(page), id).toBeEnabled({ timeout: 2000 });
    await expect(working(page)).toContainText("Агент строит интерфейс…");
  },
);

kitTest("[SV-C20] a cancel the server does not apply re-enables Cancel", async (page, id) => {
  const version = await trackVersion(page);
  await openAgentOf(page, id);
  await page.route("**/api/cancel", (route) =>
    route.fulfill({ json: { contractVersion: version(), chatId: "x", cancelled: false } }),
  );
  await sendPrompt(page, `${PROMPT} #hold`);
  await cancelButton(page).click();
  await expect(cancelButton(page), id).toBeEnabled();
  await expect(working(page)).toContainText("Агент строит интерфейс…");
  await page.unroute("**/api/cancel");
  await cancelButton(page).click();
  await expect(working(page)).toHaveCount(0, { timeout: 10_000 });
  await expect(status(page)).toHaveText("Отменено");
});

kitTest(
  "[SV-C20, SV-C13] the progress endpoint shows the repair attempt and its errors, collapsed; never the invalid draft",
  async (page, id) => {
    await openAgentOf(page, id);
    await sendPrompt(page, `${PROMPT} #repair`);
    await expect(progress(page).locator("summary"), id).toHaveText(
      "Попытка 1 не прошла проверку: 1 ошибка, исправляю (2 из 4)",
    );
    const detail = progress(page).getByText(/non-existent component 'missing'/);
    await expect(detail).toBeHidden();
    await progress(page).locator("summary").click();
    await expect(detail).toBeVisible();
    await expect(preview(page).getByText(TITLE)).toHaveCount(0);
    await expect(status(page)).toHaveText("Интерфейс готов");
    await expect(lastTurn(page)).toContainText("попыток: 2");
    await expect(preview(page).getByText(TITLE)).toBeVisible();
  },
);

kitTest(
  "[SV-C20, SV-C13] without a progress endpoint (404) the page just waits for the valid UI",
  async (page, id) => {
    let polls = 0;
    await page.route("**/api/progress**", (route) => {
      polls += 1;
      return route.fulfill({
        status: 404,
        json: { error: "not_found", message: "no such endpoint" },
      });
    });
    await openAgentOf(page, id);
    await sendPrompt(page, `${PROMPT} #repair`);
    await expect(working(page)).toBeVisible();
    await expect(page.getByTestId("agent-elapsed")).toHaveText(/^[2-9] с$/, { timeout: 10_000 });
    await expect(progress(page)).toHaveCount(0);
    await expect(status(page)).toHaveText("Интерфейс готов");
    await expect(lastTurn(page)).toContainText("попыток: 2");
    expect(polls, id).toBeGreaterThanOrEqual(1);
    expect(
      polls,
      `${id}: at most 3 answers without progress, then the page stops polling`,
    ).toBeLessThanOrEqual(3);
  },
);

kitTest(
  "[SV-C20, A3-21] failed progress polls do not stop the polling: the repair attempt still shows",
  async (page, id) => {
    const version = await trackVersion(page);
    await openAgentOf(page, id);
    let polls = 0;
    await page.route("**/api/progress**", (route) =>
      ++polls <= 3
        ? route.fulfill({ status: 502, body: "bad gateway" })
        : route.fulfill({
            json: running(version(), {
              state: "repairing",
              attempt: 2,
              errors: ["e"],
              errorCount: 1,
            }),
          }),
    );
    await page.route("**/api/prompt", async (route) => {
      await new Promise((done) => setTimeout(done, 6500));
      await route.continue();
    });
    await sendPrompt(page, PROMPT);
    await expect(progress(page), id).toBeVisible({ timeout: 6000 });
    await expect(status(page)).toHaveText("Интерфейс готов", { timeout: 10_000 });
  },
);

/** Five finished turns, then a long one; returns the history's scroll container. */
async function longChat(page: Page, id: string, withProgress: boolean) {
  const version = await trackVersion(page);
  await openAgentOf(page, id);
  for (let i = 0; i < 5; i += 1) {
    await sendPrompt(page, `${PROMPT}\n`.repeat(4) + i);
    await expect(page.getByTestId("turn-status")).toHaveCount(i + 1);
  }
  await page.route("**/api/prompt", () => {});
  if (withProgress)
    await page.route("**/api/progress**", (route) => route.fulfill({ json: running(version()) }));
  await sendPrompt(page, PROMPT);
  await expect(working(page)).toBeVisible();
  await page.waitForTimeout(1300);
  return page.getByTestId("chat-history").evaluateHandle((el) => {
    let node: HTMLElement | null = el.parentElement;
    while (node && node.scrollHeight <= node.clientHeight + 1) node = node.parentElement;
    return node!;
  });
}

kitTest(
  "[A3-18] progress polls do not pull a reader back to the end of the chat; without a progress endpoint the scroll position is kept",
  async (page, id) => {
    for (const withProgress of [false, true]) {
      await page.unrouteAll({ behavior: "ignoreErrors" });
      const history = await longChat(page, id, withProgress);
      const metrics = await history.evaluate((n) => ({ sh: n.scrollHeight, ch: n.clientHeight }));
      expect(metrics.sh, `${id}: there is history to scroll back to`).toBeGreaterThan(
        metrics.ch + 200,
      );
      await history.evaluate((n) => n.scrollTo({ top: 0 }));
      await page.waitForTimeout(2500);
      expect(
        await history.evaluate((n) => n.scrollTop),
        `${id}: the history was scrolled back to the end (progress ${withProgress})`,
      ).toBe(0);
    }
  },
  120_000,
);

kitTest(
  "[A3-19] a repeated request does not show the repair attempts of the one a proxy 504 cut off",
  async (page, id) => {
    const version = await trackVersion(page);
    await openAgentOf(page, id);
    await page.route("**/api/prompt", (route) =>
      route.fulfill({
        status: 504,
        contentType: "text/html",
        body: "<html><body>504 Gateway Time-out</body></html>",
      }),
    );
    await sendPrompt(page, PROMPT);
    await expect(status(page), id).toHaveText("Ошибка запроса");
    await expect(problem(page).getByTestId("problem-status")).toHaveText("504");
    await page.route("**/api/progress**", (route) =>
      route.fulfill({
        json: running(version(), {
          state: "repairing",
          attempt: 3,
          errorCount: 2,
          errors: ["a", "b"],
          elapsedMs: 90_000,
        }),
      }),
    );
    await page.route("**/api/prompt", () => {});
    await lastTurn(page).getByRole("button", { name: "Повторить" }).click();
    await expect(working(page)).toBeVisible();
    await page.waitForTimeout(1500);
    await expect(progress(page)).toHaveCount(0);
  },
);

kitTest(
  "[A4-22] a body that stalls mid-way: giving up ends the turn as cancelled, not as «не JSON»",
  async (page, id) => {
    const server: Server = createServer((_request, response) => {
      response.writeHead(200, { "Content-Type": "application/json" });
      response.write('{"status":"ok","messa');
    });
    await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
    const { port } = server.address() as AddressInfo;
    try {
      await openAgentOf(page, id);
      await page.route("**/api/prompt", (route) =>
        route.continue({ url: `http://127.0.0.1:${port}/` }),
      );
      await sendPrompt(page, PROMPT);
      await cancelButton(page).click();
      await expect(page.getByTestId("cancel-unconfirmed"), id).toBeVisible();
      await cancelButton(page).click();
      await expect(status(page)).toHaveText("Отменено");
    } finally {
      server.closeAllConnections();
      server.close();
    }
  },
);
