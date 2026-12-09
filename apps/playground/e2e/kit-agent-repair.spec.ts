import { expect, type Page } from "@playwright/test";
import { lastTurn, preview, PROMPT, sendPrompt } from "../../../scripts/e2e/agent.ts";
import { componentsOf, payloadOf, TITLE, tamper, type Reply } from "./support/agent-kit.ts";
import { kitTest, openAgentOf } from "./support/kits.ts";

// DEC-063 / DEC-064 for every kit: a reply the page's kit rejects goes back to the agent once as a repair turn in
// the same chat (via /prompt, `repairOf` = the rejected reply's turnId); still invalid → placeholder + «Повторить».
// The server's real reply (the fake ACP agent's form in the kit's catalog) is broken on its way to the page.

/** The first `broken` replies of the page's /prompt get a child id that is never defined; later ones pass as served. */
async function breakReplies(page: Page, broken: number) {
  const turnIds: (string | undefined)[] = [];
  const { sent } = await tamper(page, (reply, ordinal) => {
    if (ordinal > broken) return undefined;
    turnIds.push(reply.turnId);
    componentsOf(reply)[0]?.children?.push("missing");
    return reply;
  });
  return { sent, turnIds };
}

kitTest(
  "a reply the kit rejects is sent back once with the exact errors and the rejected turnId; the repaired UI is shown",
  async (page, id) => {
    await openAgentOf(page, id);
    const { sent, turnIds } = await breakReplies(page, 1);
    await sendPrompt(page, PROMPT);
    await expect(page.getByTestId("repair-request")).toBeVisible();
    await expect(lastTurn(page).getByTestId("turn-status")).toHaveText("Интерфейс готов");
    await expect(preview(page).getByText(TITLE)).toBeVisible();
    expect(sent).toHaveLength(2);
    expect(sent[1]?.["chatId"]).toBe(sent[0]?.["chatId"]);
    expect(String(sent[1]?.["text"])).toContain("missing");
    expect(sent[1]?.["repairOf"]).toBe(turnIds[0]);
    expect(turnIds[0]).toBeTruthy();
  },
);

kitTest(
  "a repair that is rejected again is not repaired twice: placeholder and «Повторить»",
  async (page, id) => {
    await openAgentOf(page, id);
    const { sent } = await breakReplies(page, 2);
    await sendPrompt(page, PROMPT);
    await expect(page.getByTestId("repair-request")).toBeVisible();
    await expect(lastTurn(page).getByTestId("turn-status")).toHaveText(
      "Интерфейс отклонён страницей",
    );
    await page.waitForTimeout(1000);
    expect(sent).toHaveLength(2);
    await expect(preview(page).getByText(TITLE)).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Повторить" }).last()).toBeVisible();
  },
);

/** A second surface that shows `title` and, when `broken`, a text bound to an object (a kit cannot draw that). */
const extra = (catalogId: string, title: string, broken: boolean) => [
  { version: "v0.9", createSurface: { surfaceId: "extra", catalogId } },
  {
    version: "v0.9",
    updateComponents: {
      surfaceId: "extra",
      components: [
        {
          id: "root",
          component: "Flex",
          direction: "column",
          children: broken ? ["head", "boom"] : ["head"],
        },
        { id: "head", component: "Text", text: title },
        ...(broken ? [{ id: "boom", component: "Text", text: { path: "/obj" } }] : []),
      ],
    },
  },
  { version: "v0.9", updateDataModel: { surfaceId: "extra", path: "/", value: { obj: { a: 1 } } } },
];

kitTest(
  "a follow-up the kit cannot draw: the repair names it in repairOf, the earlier surface stays, the repaired UI is shown",
  async (page, id) => {
    await openAgentOf(page, id);
    const turnIds: (string | undefined)[] = [];
    let catalogId = "";
    const { sent } = await tamper(page, (reply, ordinal) => {
      turnIds.push(reply.turnId);
      if (ordinal === 1) {
        catalogId = payloadOf<{ catalogId: string }>(reply, "createSurface").catalogId;
        return undefined;
      }
      return {
        ...reply,
        messages: extra(catalogId, ordinal === 2 ? "Сломано" : "Исправлено", ordinal === 2),
      };
    });
    await sendPrompt(page, PROMPT);
    await expect(lastTurn(page).getByTestId("turn-status")).toHaveText("Интерфейс готов");
    await sendPrompt(page, "Добавь второй экран");
    await expect(page.getByTestId("repair-request"), id).toBeVisible();
    await expect(preview(page).getByText("Исправлено")).toBeVisible();
    await expect(lastTurn(page).getByTestId("turn-status")).toHaveText("Интерфейс готов");
    await expect(preview(page).getByText("Сломано")).toHaveCount(0);
    await expect(preview(page).getByText(TITLE)).toBeVisible();
    expect(
      sent.map((request) => request["repairOf"]),
      id,
    ).toEqual([undefined, undefined, turnIds[1]]);
    expect(turnIds[1], id).toBeTruthy();
  },
);

kitTest(
  "a reply without turnId is repaired without repairOf, and so is the next prompt",
  async (page, id) => {
    await openAgentOf(page, id);
    const { sent } = await tamper(page, ({ turnId: _dropped, ...reply }, ordinal) => {
      if (ordinal === 1) componentsOf(reply as Reply)[0]?.children?.push("missing");
      return reply as Reply;
    });
    await sendPrompt(page, PROMPT);
    await expect(page.getByTestId("repair-request"), id).toBeVisible();
    await expect(preview(page).getByText(TITLE)).toBeVisible();
    await sendPrompt(page, "Ещё раз");
    await expect(page.getByTestId("chat-turn")).toHaveCount(3);
    expect(sent, id).toHaveLength(3);
    for (const request of sent) expect("repairOf" in request, id).toBe(false);
  },
);
