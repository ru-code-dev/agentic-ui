import { expect } from "@playwright/test";
import { preview, PROMPT, sendPrompt } from "../../../scripts/e2e/agent.ts";
import {
  ask,
  componentsOf,
  nav,
  problem,
  status,
  TITLE,
  tamper,
  trackVersion,
  type Reply,
} from "./support/agent-kit.ts";
import { kitTest, openAgentOf } from "./support/kits.ts";

// What the Agent page of EVERY kit does with answers it must not show, or shows only in part: the real server's
// answer (the fake agent's form in the kit's catalog) is changed on its way to the page.

const REJECTED = "Интерфейс отклонён страницей";

kitTest(
  "[A3-14] an answer of the wrong shape is an error placeholder with the details, the app stays",
  async (page, id) => {
    await ask(page, id, (reply) => ({ ...reply, status: "partial", messages: [] }));
    await expect(status(page), id).toHaveText("Ошибка запроса");
    await expect(nav(page)).toBeVisible();
    await expect(problem(page).getByTestId("problem-request")).toHaveText("POST /api/prompt");
    await expect(problem(page).getByTestId("problem-status")).toHaveText("200");
    await expect(problem(page).getByTestId("problem-details")).toContainText('"status" must be');

    await ask(page, id, (reply) => ({ ...reply, errors: undefined }));
    await expect(status(page), id).toHaveText("Ошибка запроса");
    await expect(problem(page)).toContainText('"errors" is missing');

    await ask(page, id, (reply) => ({ ...reply, messages: null }));
    await expect(status(page), id).toHaveText("Ошибка запроса");
    await expect(page.getByTestId("turn-result")).not.toContainText("network");
    await problem(page).getByText("Ответ сервера (фрагмент)").click();
    await expect(problem(page).getByTestId("problem-excerpt")).toContainText('"messages":null');

    await page.route("**/api/prompt", (route) =>
      route.fulfill({ status: 500, json: { status: "error", message: "database unavailable" } }),
    );
    await sendPrompt(page, PROMPT);
    await expect(problem(page).getByTestId("problem-title"), id).toHaveText("database unavailable");
    await expect(problem(page).getByTestId("problem-status")).toHaveText("500");
  },
);

const invalid: Record<string, (reply: Reply) => void> = {
  "a child id that is never defined": (reply) => componentsOf(reply)[0]?.children?.push("missing"),
  "an unknown component": (reply) => {
    const [, second] = componentsOf(reply);
    if (second !== undefined) second.component = "Bogus";
  },
  "no root component": (reply) => {
    const [root] = componentsOf(reply);
    if (root !== undefined) root.id = "notroot";
  },
};

kitTest(
  "[A3-15] an ok answer the kit's validator rejects is never rendered and never «Интерфейс готов»",
  async (page, id) => {
    for (const [name, mutate] of Object.entries(invalid)) {
      await ask(page, id, (reply) => {
        mutate(reply);
        return reply;
      });
      await expect(status(page), `${id}: ${name}`).toHaveText(REJECTED);
      await expect(problem(page)).toHaveAttribute("data-kind", "invalid-ui");
      await expect(preview(page).getByText("[Loading")).toHaveCount(0);
      await expect(preview(page).getByText(TITLE)).toHaveCount(0);
    }
  },
);

kitTest(
  "[A4-15, A4-23] «Повторить» under a rejected turn asks the agent again; the placeholder names POST /api/prompt",
  async (page, id) => {
    const sent = await ask(page, id, (reply) => {
      componentsOf(reply)[0]?.children?.push("missing");
      return reply;
    });
    await expect(status(page), id).toHaveText(REJECTED);
    await expect(problem(page).getByTestId("problem-request")).toHaveText("POST /api/prompt");
    await expect(page.getByTestId("repair-request")).toBeVisible();
    await expect(status(page)).toHaveText(REJECTED);
    expect(sent).toHaveLength(2);
    await page.getByRole("button", { name: "Повторить" }).last().click();
    await expect.poll(() => sent.length, { message: id }).toBe(3);
  },
);

kitTest(
  "[DEC-056] an answer without contractVersion is a placeholder, nothing is rendered; the model list too",
  async (page, id) => {
    const version = await trackVersion(page);
    await openAgentOf(page, id);
    const pageVersion = version();
    expect(pageVersion, `${id}: the server names a contract version`).not.toBe("");
    await page.route("**/api/models**", async (route) => {
      const real = await route.fetch();
      const { contractVersion: _dropped, ...models } = (await real.json()) as Record<
        string,
        unknown
      >;
      return route.fulfill({ response: real, json: models });
    });
    await tamper(page, ({ contractVersion: _dropped, ...reply }) => reply);
    await page.goto("/agent");
    await expect(page.getByTestId("agent-notice")).toContainText(
      "Версия контракта сервера не указана",
    );
    await expect(page.getByRole("combobox", { name: "Модель" })).toHaveCount(0);
    await sendPrompt(page, PROMPT);
    await expect(problem(page).getByTestId("problem-title"), id).toHaveText(
      `Версия контракта сервера не указана ≠ версии страницы ${pageVersion} — обновите одну из сторон`,
    );
    await expect(preview(page).getByText(TITLE)).toHaveCount(0);
  },
);

/** A reply that re-points the form's root at its title and `child`, defining only "hint". */
const extend = (child: string) => [
  {
    version: "v0.9",
    updateComponents: {
      surfaceId: "e2e-form",
      components: [
        { id: "root", component: "Flex", direction: "column", children: ["title", child] },
        { id: "hint", component: "Text", text: "Подсказка" },
      ],
    },
  },
];
const withHint = extend("hint");
const withGhost = extend("nowhere");

kitTest(
  "[SV-C28] a follow-up that updates a surface the chat never created is rejected; the shown surface stays",
  async (page, id) => {
    const ghost = [
      {
        version: "v0.9",
        updateComponents: {
          surfaceId: "ghost",
          components: [{ id: "root", component: "Text", text: "призрак" }],
        },
      },
    ];
    await ask(page, id, (reply, ordinal) =>
      ordinal === 1 ? undefined : { ...reply, messages: ghost },
    );
    await expect(preview(page).getByText(TITLE), id).toBeVisible();
    await sendPrompt(page, "обнови");
    await expect(status(page), id).toHaveText(REJECTED);
    await expect(problem(page).getByTestId("problem-details")).toContainText("ghost");
    await expect(preview(page).getByText(TITLE)).toBeVisible();
    await expect(preview(page).getByText("призрак")).toHaveCount(0);
  },
);

kitTest(
  "[SV-C28] a follow-up may name components an earlier reply defined; a dangling one is rejected and the shown UI stays",
  async (page, id) => {
    await ask(page, id, (reply, ordinal) =>
      ordinal === 1 ? undefined : { ...reply, messages: ordinal === 2 ? withHint : withGhost },
    );
    await expect(preview(page).getByText(TITLE), id).toBeVisible();
    await sendPrompt(page, "добавь подсказку");
    await expect(status(page), id).toHaveText("Интерфейс готов");
    await expect(preview(page).getByText("Подсказка")).toBeVisible();
    await expect(preview(page).getByText(TITLE)).toBeVisible();
    await sendPrompt(page, "ещё");
    await expect(status(page), id).toHaveText(REJECTED);
    await expect(problem(page).getByTestId("problem-details")).toContainText("nowhere");
    await expect(preview(page).getByText("Подсказка")).toBeVisible();
  },
);

kitTest(
  "[A4-21] a /cancel answer of the wrong shape is a page notice with the details",
  async (page, id) => {
    const version = await trackVersion(page);
    await openAgentOf(page, id);
    await page.route("**/api/cancel", (route) =>
      route.fulfill({ json: { contractVersion: version(), chatId: "x", cancelled: "yes" } }),
    );
    await sendPrompt(page, `${PROMPT} #hold`);
    await page.getByRole("button", { name: "Отменить" }).click();
    await expect(page.getByTestId("agent-notice"), id).toContainText("POST /api/cancel");
    await page.getByRole("button", { name: "Отменить" }).click();
    await expect(status(page)).toHaveText("Отменено");
  },
);
