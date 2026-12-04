import { expect, test, type Page } from "@playwright/test";
import { watchConsole } from "../../../scripts/e2e/console.ts";
import { openBlock } from "../../../scripts/e2e/workspace.ts";
import { apiCalls, deployed, expectOnlyTheFolder, PLACES } from "./support/deployed.ts";
import { expectRendered, firstComposition } from "./support/kit-pages.ts";
import {
  editorMessages,
  expectSomeVisible,
  kitIds,
  showKit,
  visibleTexts,
} from "./support/kits.ts";

/**
 * R2-STATIC / R2-OFFLINE: the built playground folder served by a plain static host (support/deployed.ts) under a
 * sub-path and at the server root. Pages other than Agent and Live may touch only files of the folder; Agent and Live
 * only their own `api/` calls, and they say that there is no agent server.
 */
const REQUEST = "Покажи форму заявки на карту";

const shellOf = (page: Page) => page.locator("aside[data-kit]");
const navLink = (page: Page, name: string) =>
  page.getByRole("navigation", { name: "Pages" }).getByRole("link", { name });

/** Opens `path` (relative to the folder) and checks the page in its navigation; again after a reload. */
async function visit(page: Page, path: string, nav: string, shows: () => Promise<void>) {
  await page.goto(path);
  await expect(navLink(page, nav), path).toHaveAttribute("aria-current", "page");
  await shows();
  await page.reload();
  await expect(navLink(page, nav), `${path} reloaded`).toHaveAttribute("aria-current", "page");
  await shows();
}

for (const { name, prefix } of PLACES) {
  test(`[PG-27, R2-STATIC, R2-OFFLINE] ${name}: every page but Agent and Live works from the static folder alone, by deep link and reload, with requests only inside it`, async ({
    browser,
  }) => {
    test.setTimeout(180_000);
    await deployed(browser, prefix, async (deployment) => {
      const { page } = deployment;
      const console = watchConsole(page);
      for (const id of await kitIds(page)) {
        // The Workspace: an example from the menu opens in its own buffer and renders in the preview iframe.
        await showKit(page, id, "");
        await page.getByTestId(`example-${await firstComposition(page)}`).click();
        await expect(page.getByTestId("editor-status")).toHaveText("Valid");
        await expect(page.getByTestId("device-frame")).toHaveAttribute("src", `${prefix}/preview/`);
        const messages = await editorMessages(page);
        await expectRendered(page, messages);
        const [tab] = await Promise.all([
          page.context().waitForEvent("page"),
          page.getByRole("button", { name: "Open in new tab" }).click(),
        ]);
        await expectSomeVisible(tab, visibleTexts(messages));
        expect(new URL(tab.url()).pathname, "the new-tab preview").toBe(`${prefix}/preview/`);
        await tab.close();

        // Every component page by deep link and reload; its demo opens in the Workspace.
        await visit(page, "components", "Components", async () => {
          await expect(page.locator("[data-testid^=card-]").first()).toBeVisible();
        });
        const components = await page
          .locator("[data-testid^=card-]")
          .evaluateAll((nodes) =>
            nodes.map((node) => (node.getAttribute("data-testid") ?? "").slice("card-".length)),
          );
        expect(components.length, id).toBeGreaterThan(0);
        for (const component of components)
          await visit(page, `components/${component}`, "Components", async () => {
            await expect(page.getByRole("heading", { level: 1, name: component })).toBeVisible();
            await expect(page.getByTestId(`scoped-${component}`)).toBeAttached();
          });
        await page.getByRole("button", { name: "Open in Workspace" }).click();
        await expect(page).toHaveURL(new RegExp(`${prefix}/$`));
        await expect(page.getByTestId("editor-status")).toHaveText("Valid");

        // LLM context: the tokenizer is a file of the folder.
        await visit(page, "llm-context", "LLM context", async () => {
          await expect(page.getByTestId("token-count").locator("span").first()).toHaveText(
            /^[\d,]+$/,
          );
        });
        expect(
          deployment.urls.some(
            (url) => url.endsWith("/tokenizer.json") && url.includes(`${prefix}/tokenizers/`),
          ),
          "the tokenizer is fetched from the folder",
        ).toBe(true);

        // Every Integration page, Scripted: a request is answered by the in-browser agent.
        const menu = page.locator('nav[aria-label="Интеграция"] a');
        const pages = await menu.evaluateAll((links) =>
          links.map((link) => link.getAttribute("href") ?? ""),
        );
        expect(pages.length, id).toBeGreaterThan(0);
        for (const href of pages) {
          expect(href.startsWith(`${prefix}/integration/`), href).toBe(true);
          await page.goto(href);
          const demo = page.getByTestId("integration-demo");
          await expect(demo).toHaveAttribute("data-mode", "scripted");
          await demo.getByRole("textbox").first().fill(REQUEST);
          await demo
            .getByRole("button", { name: /^Отправить/ })
            .first()
            .click();
          await page.getByRole("tab", { name: /^События/ }).click();
          await expect(
            page
              .locator('[data-testid="integration-event"][data-request="POST /prompt"]')
              .first()
              .getByTestId("integration-event-status"),
            href,
          ).toHaveText("200");
          await page.getByRole("tab", { name: "JSON" }).click();
          await openBlock(page.getByTestId("integration-answer").first());
          await expect(page.getByTestId("integration-json")).toContainText("contractVersion");
          await page.reload();
          await expect(page.getByTestId("integration-demo")).toHaveAttribute(
            "data-mode",
            "scripted",
          );
        }
        await page.goto("integration");
        await expect(page.getByTestId("integration-demo")).toBeVisible();

        // The preview document by its own URL, the way the iframe and a shared link load it.
        await page.goto(`preview?kit=${id}`);
        await expect(page).toHaveURL(new RegExp(`${prefix}/preview/\\?kit=${id}$`));
        await expect(page.getByTestId("preview-root")).toBeAttached();
        await expect(shellOf(page)).toHaveCount(0);
      }
      console.expectClean();
      expectOnlyTheFolder(deployment);
      expect(apiCalls(deployment)).toEqual([]);
    });
  });

  test(`[R2-OFFLINE, R2-NOSERVER] ${name}: Agent and Live call only their own api/, say that there is no agent server, and stay usable`, async ({
    browser,
  }) => {
    test.setTimeout(120_000);
    await deployed(browser, prefix, async (deployment) => {
      const { page } = deployment;
      for (const id of await kitIds(page)) {
        const before = apiCalls(deployment).length;
        await showKit(page, id, "agent");
        await expect(page.getByTestId("agent-chat")).toHaveAttribute("data-restored", "true");
        const notice = page.getByTestId("no-agent-server");
        await expect(notice).toBeVisible();
        await expect(notice).toContainText("Нет агент-сервера");
        await page.waitForTimeout(500);
        expect(
          apiCalls(deployment)
            .slice(before)
            .map((url) => new URL(url).pathname.replace(`${prefix}/api/`, "")),
          `${id}: after the health check says no server no other api call follows`,
        ).toEqual(["health"]);
        await expect(notice).toContainText(`${prefix}/api/`);
        await expect(page.getByTestId("agent-working")).toHaveCount(0);
        await page.getByRole("textbox", { name: "Данные и инструкция" }).fill("Покажи таблицей");
        await page.getByRole("button", { name: "Отправить", exact: true }).click();
        const turn = page.getByTestId("chat-turn").last();
        await expect(turn.getByTestId("problem-title")).toHaveText("Нет агент-сервера");
        await expect(turn.getByTestId("turn-status")).toHaveText("Ошибка запроса");
        await expect(turn).not.toContainText("Failed to fetch");
        await expect(page.getByTestId("agent-working")).toHaveCount(0);
        await page.getByRole("button", { name: "Проверить снова" }).click();
        await expect(notice).toBeVisible();
        await page.getByRole("button", { name: "Новый чат" }).click();
        await expect(page.getByTestId("chat-turn")).toHaveCount(0);

        await page.goto("integration/byo-chat");
        await expect(page.getByTestId("no-agent-server")).toHaveCount(0);
        await page.getByRole("radio", { name: "Live" }).click();
        await expect(page.getByTestId("integration-demo")).toHaveAttribute("data-mode", "live");
        await expect(page.getByTestId("no-agent-server")).toBeVisible();
        const demo = page.getByTestId("integration-demo");
        await demo.getByRole("textbox").first().fill(REQUEST);
        await demo
          .getByRole("button", { name: /^Отправить/ })
          .first()
          .click();
        await expect(demo).toContainText("Ошибка: Нет агент-сервера");
        await expect(demo).not.toContainText("Failed to fetch");
        await page.getByRole("radio", { name: "Scripted" }).click();
        await expect(page.getByTestId("no-agent-server")).toHaveCount(0);
      }
      const calls = apiCalls(deployment);
      expect(calls.length).toBeGreaterThan(0);
      for (const url of calls) expect(new URL(url).origin, url).toBe(deployment.host.origin);
      const elsewhere = deployment.urls.filter(
        (url) =>
          !/^(data|blob|about):/.test(url) && !new URL(url).pathname.startsWith(`${prefix}/`),
      );
      expect(elsewhere).toEqual([]);
      expect(
        deployment.host.requests.filter(
          ({ status, url }) => status >= 400 && !url.startsWith(`${prefix}/api/`),
        ),
      ).toEqual([]);
    });
  });
}

test("[R2-STATIC] a host that answers a folder URL with its index.html and no redirect still loads the page", async ({
  browser,
}) => {
  await deployed(
    browser,
    "/atomic-a2ui/playground",
    async ({ page, host }) => {
      await page.goto("components/Button");
      await expect(page).toHaveURL(/\/components\/Button\/$/);
      await expect(page.getByRole("heading", { level: 1, name: "Button" })).toBeVisible();
      expect(host.requests.some(({ status }) => status === 301)).toBe(false);
      await page.goto("preview");
      await expect(page).toHaveURL(/\/preview\/$/);
      await expect(page.getByTestId("preview-root")).toBeAttached();
    },
    { folders: "serve" },
  );
});

test("[R2-STATIC] on a host that serves a folder without a redirect the preview iframe and the new-tab link load the folder's own preview/: nothing outside it, no response of 400 or more", async ({
  browser,
}) => {
  await deployed(
    browser,
    "/atomic-a2ui/playground",
    async (deployment) => {
      const { page, prefix } = deployment;
      const [id = ""] = await kitIds(page);
      await showKit(page, id, "");
      await page.getByTestId(`example-${await firstComposition(page)}`).click();
      await expectRendered(page, await editorMessages(page));
      await expect(page.getByTestId("device-frame")).toHaveAttribute("src", `${prefix}/preview/`);
      const [tab] = await Promise.all([
        page.context().waitForEvent("page"),
        page.getByRole("button", { name: "Open in new tab" }).click(),
      ]);
      await expect(tab.getByTestId("preview-root")).toBeAttached();
      expectOnlyTheFolder(deployment);
    },
    { folders: "serve" },
  );
});
