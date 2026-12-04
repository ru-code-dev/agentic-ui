import { expect, type Page } from "@playwright/test";
import { lastTurn, preview, PROMPT, sendPrompt } from "../../../scripts/e2e/agent.ts";
import { dataModelEditor } from "../../../scripts/e2e/workspace.ts";
import { enterName, expectName, status, TITLE, working, type Reply } from "./support/agent-kit.ts";
import { openWorkspaceOf } from "./support/kit-pages.ts";
import { kitTest, openAgentOf } from "./support/kits.ts";

// The Agent page of EVERY kit on failing requests: single requests of the real agent server (and its fake ACP
// agent) are broken by page.route; and on browsers whose APIs differ.

const SUBMIT = "Отправить заявку";

const requestsTo = (page: Page, path: string) => {
  const seen: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes(path)) seen.push(request.postData() ?? "");
  });
  return seen;
};

kitTest(
  "[SV-C20, PR-03] an action clicked while a turn runs is not sent and the Events tab says so",
  async (page, id) => {
    await openAgentOf(page, id);
    await sendPrompt(page, PROMPT);
    await expect(preview(page).getByText(TITLE)).toBeVisible();
    await page.route("**/api/prompt", async (route) => {
      await new Promise((done) => setTimeout(done, 2500));
      await route.continue();
    });
    const actions = requestsTo(page, "/api/action");
    await sendPrompt(page, `${PROMPT} второй`);
    await expect(working(page)).toBeVisible();
    await preview(page).getByRole("button", { name: SUBMIT }).click();
    await page.getByRole("tab", { name: /^События/ }).click();
    await expect(page.getByTestId("event-name").first(), id).toHaveText(
      "form.submit (не отправлено: агент занят)",
    );
    await expect(working(page)).toHaveCount(0, { timeout: 10_000 });
    await expect(status(page)).toHaveText("Интерфейс готов");
    expect(actions).toEqual([]);
  },
);

kitTest(
  "[PR-03, SV-C20] a failed action becomes an error turn; Повторить repeats that action with its data model",
  async (page, id) => {
    await openAgentOf(page, id);
    await sendPrompt(page, PROMPT);
    await expect(preview(page).getByText(TITLE)).toBeVisible();
    await enterName(page, "Анна");
    await page.route("**/api/action", (route) => route.abort("connectionrefused"));
    await preview(page).getByRole("button", { name: SUBMIT }).click();
    await expect(status(page), id).toHaveText("Ошибка запроса");
    await expect(lastTurn(page)).toContainText("network");
    await expect(page.getByRole("button", { name: "Отправить", exact: true })).toBeDisabled();
    await page.unroute("**/api/action");
    const prompts = requestsTo(page, "/api/prompt");
    const action = page.waitForRequest((request) => request.url().endsWith("/api/action"));
    await lastTurn(page).getByRole("button", { name: "Повторить" }).click();
    expect((await action).postDataJSON()).toMatchObject({
      event: { name: "form.submit" },
      dataModel: { form: { name: "Анна" } },
    });
    await expect(preview(page).getByText("Заявка принята: Анна")).toBeVisible();
    expect(prompts).toEqual([]);
  },
);

kitTest(
  "[PR-03, SV-C9] a 500 whose body is the fallback outcome renders the fallback surface",
  async (page, id) => {
    await openAgentOf(page, id);
    const fallback = page.waitForResponse((response) => response.url().endsWith("/api/prompt"));
    await sendPrompt(page, `${PROMPT} #fallback`);
    await expect(status(page), id).toHaveText("Не удалось построить интерфейс", {
      timeout: 30_000,
    });
    const body = (await (await fallback).json()) as Reply;
    expect(body.status, id).toBe("fallback");
    await page.getByRole("button", { name: "Новый чат" }).click();
    await expect(page.getByTestId("chat-turn")).toHaveCount(0);
    await page.route("**/api/prompt", (route) => route.fulfill({ status: 500, json: body }));
    await sendPrompt(page, PROMPT);
    await expect(status(page), id).toHaveText("Не удалось построить интерфейс");
    await expect(preview(page).getByText("Не удалось построить интерфейс").first()).toBeVisible();
    await expect(preview(page).getByRole("button", { name: "Повторить" })).toBeVisible();
  },
  120_000,
);

kitTest(
  "[PR-03] a 500 without a JSON body, and a server that is down, give an error turn; the page stays usable",
  async (page, id) => {
    await openAgentOf(page, id);
    await page.route("**/api/prompt", (route) => route.fulfill({ status: 500, body: "oops" }));
    await sendPrompt(page, PROMPT);
    await expect(status(page), id).toHaveText("Ошибка запроса");
    await expect(lastTurn(page)).toContainText("http_500");
    await page.route("**/api/prompt", (route) => route.abort("connectionrefused"));
    await sendPrompt(page, PROMPT);
    await expect(status(page)).toHaveText("Ошибка запроса");
    await expect(lastTurn(page)).toContainText("network");
    await page.unroute("**/api/prompt");
    await sendPrompt(page, PROMPT);
    await expect(status(page)).toHaveText("Интерфейс готов");
    await expect(preview(page).getByText(TITLE)).toBeVisible();
  },
);

kitTest(
  "[SV-C20] a failed progress poll does not stop the polling: the repair attempt still shows",
  async (page, id) => {
    let polls = 0;
    await page.route("**/api/progress**", (route) =>
      ++polls === 1 ? route.fulfill({ status: 502, body: "bad gateway" }) : route.fallback(),
    );
    await openAgentOf(page, id);
    await sendPrompt(page, `${PROMPT} #repair`);
    await expect(page.getByTestId("agent-progress").locator("summary"), id).toHaveText(
      "Попытка 1 не прошла проверку: 1 ошибка, исправляю (2 из 4)",
    );
    await expect(status(page)).toHaveText("Интерфейс готов");
  },
);

kitTest(
  "[A4-20] a Data model edit that is not an object is refused in the panel; the next server reply is not blamed",
  async (page, id) => {
    await openAgentOf(page, id);
    await sendPrompt(page, PROMPT);
    await expect(status(page)).toHaveText("Интерфейс готов");
    await page.route("**/api/action", async (route) => {
      const real = await route.fetch();
      const reply: Reply = {
        ...((await real.json()) as Reply),
        messages: [
          {
            version: "v0.9",
            updateDataModel: { surfaceId: "e2e-form", path: "/form/name", value: "OK" },
          },
        ],
      };
      return route.fulfill({ response: real, json: reply });
    });
    await page.getByRole("tab", { name: /Модель данных/ }).click();
    const editor = await dataModelEditor(page);
    for (const edit of ["123", "[1,2,3]", '"текст"', "null"]) {
      await editor.fill(edit);
      await page.getByRole("button", { name: "Применить" }).click();
      await expect(
        page.getByText("Корень модели данных должен быть JSON-объектом"),
        `${id}: ${edit}`,
      ).toBeVisible();
    }
    await preview(page).getByRole("button", { name: SUBMIT }).click();
    await expect(status(page), id).toHaveText("Интерфейс готов");
    await expectName(page, "OK");
  },
);

kitTest(
  "[A4-13] without crypto.randomUUID (an insecure origin) /agent opens with its composer; /preview and the workspace preview render",
  async (page, id) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.addInitScript(() => {
      Reflect.deleteProperty(Crypto.prototype, "randomUUID");
    });
    await openAgentOf(page, id);
    expect(await page.evaluate(() => "randomUUID" in crypto), id).toBe(false);
    await expect(page.getByRole("textbox", { name: "Данные и инструкция" })).toBeVisible();
    await expect(page.getByTestId("route-failed")).toHaveCount(0);
    await page.goto("/preview");
    await expect(page.getByTestId("preview-root")).toBeAttached();
    await openWorkspaceOf(page, id);
    expect(errors, id).toEqual([]);
  },
);

kitTest(
  "[OWN-01] a Promise-returning scrollIntoView never crashes the chat across turns",
  async (page, id) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.addInitScript(() => {
      Element.prototype.scrollIntoView = function () {
        return Promise.resolve() as unknown as undefined;
      };
    });
    await openAgentOf(page, id);
    for (let i = 0; i < 3; i += 1) {
      await sendPrompt(page, `${PROMPT} ${i}`);
      await expect(page.getByTestId("turn-status"), id).toHaveCount(i + 1);
    }
    await expect(status(page)).toHaveText("Интерфейс готов");
    await page.getByRole("button", { name: "Новый чат" }).click();
    await expect(page.getByTestId("chat-turn")).toHaveCount(0);
    expect(errors, id).toEqual([]);
  },
);

kitTest(
  "[OWN-01, A3-13] a throw inside the chat's effects is a placeholder next to the sidebar, never a black page",
  async (page, id) => {
    await page.addInitScript(() => {
      Element.prototype.scrollIntoView = function () {
        throw new TypeError("destroy is not a function (forced)");
      };
    });
    await openAgentOf(page, id);
    await sendPrompt(page, PROMPT);
    const nav = page.getByRole("navigation", { name: "Pages" });
    await expect(page.getByTestId("route-failed"), id).toContainText(
      "destroy is not a function (forced)",
    );
    await expect(nav).toBeVisible();
    await nav.getByRole("link", { name: "Components" }).click();
    await expect(page).toHaveURL(/\/components\/$/);
    await expect(page.getByTestId("route-failed")).toHaveCount(0);
  },
);
