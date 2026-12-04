import { dataModelEditor } from "../../../../scripts/e2e/workspace.ts";
import { expect, type Page, type Route } from "@playwright/test";
import { lastTurn, preview, PROMPT, sendPrompt } from "../../../../scripts/e2e/agent.ts";
import { openAgentOf } from "./kits.ts";

/** What the Agent page specs share: the fake agent's form, and the answers a spec makes the page see. */

export const TITLE = "Заявка на карту";

export const status = (page: Page) => lastTurn(page).getByTestId("turn-status");
export const nav = (page: Page) => page.getByRole("navigation", { name: "Pages" });
export const problem = (page: Page) => page.getByTestId("turn-problem").last();
export const working = (page: Page) => page.getByTestId("agent-working");
export const send = (page: Page) => page.getByRole("button", { name: "Отправить", exact: true });

type Message = Record<string, unknown>;

/** A server answer of `/prompt` as far as the specs change it. */
export interface Reply {
  contractVersion?: string;
  status?: string;
  text?: string;
  messages: Message[] | null;
  errors?: string[] | undefined;
  turnId?: string;
}

interface Component {
  id: string;
  component: string;
  children?: string[];
}

/** The payload of the reply's first message of `kind` (`updateComponents`, `createSurface`, …); the form has them all. */
export function payloadOf<T>(reply: Reply, kind: string): T {
  const message = reply.messages?.find((candidate) => candidate[kind] !== undefined);
  if (message === undefined) throw new Error(`the reply has no ${kind} message`);
  return message[kind] as T;
}

/** The components of the form the reply builds (the root first). */
export const componentsOf = (reply: Reply): Component[] =>
  payloadOf<{ components: Component[] }>(reply, "updateComponents").components;

/** Answers every `/prompt` with the server's real reply after `change` (given the reply and its ordinal). */
export async function tamper(
  page: Page,
  change: (reply: Reply, ordinal: number) => Reply | undefined,
): Promise<{ readonly sent: Record<string, unknown>[] }> {
  const sent: Record<string, unknown>[] = [];
  await page.route("**/api/prompt", async (route) => {
    sent.push(route.request().postDataJSON() as Record<string, unknown>);
    const real = await route.fetch();
    const changed = change((await real.json()) as Reply, sent.length);
    return changed === undefined
      ? route.fulfill({ response: real })
      : route.fulfill({ response: real, json: changed });
  });
  return { sent };
}

/** The contract version the server names for the page's kit: noted from the model lists the page asks for. */
export async function trackVersion(page: Page): Promise<() => string> {
  let version = "";
  await page.route("**/api/models**", async (route: Route) => {
    const real = await route.fetch();
    version = ((await real.json()) as { contractVersion?: string }).contractVersion ?? version;
    return route.fulfill({ response: real });
  });
  return () => version;
}

/** The value of the form's name field, whichever way the kit shows it: an input's value or a text. */
export async function expectName(page: Page, name: string): Promise<void> {
  const field = preview(page).getByRole("textbox", { name: "Имя" });
  if ((await field.count()) > 0) await expect(field).toHaveValue(name);
  else await expect(preview(page).getByText(name, { exact: true }).first()).toBeVisible();
}

/** The user gives the form a name: typed into its field when the kit has one, else edited in the Data model tab. */
export async function enterName(page: Page, name: string): Promise<void> {
  const field = preview(page).getByRole("textbox", { name: "Имя" });
  if ((await field.count()) > 0) return field.fill(name);
  await page.getByRole("tab", { name: /^Модель данных/ }).click();
  const editor = await dataModelEditor(page);
  const model = JSON.parse(await editor.inputValue()) as { form: Record<string, unknown> };
  await editor.fill(JSON.stringify({ ...model, form: { ...model.form, name } }));
  await page.getByRole("button", { name: "Применить" }).click();
  await expect(preview(page).getByText(name, { exact: true }).first()).toBeVisible();
}

/** The body of a `/progress` answer while the server works (`over` changes its fields). */
export const running = (version: string, over: Record<string, unknown> = {}) => ({
  contractVersion: version,
  chatId: "x",
  state: "running",
  attempt: 1,
  maxAttempts: 4,
  errors: [],
  errorCount: 0,
  elapsedMs: 500,
  ...over,
});

/** The form's name is not `name` any more: an input is empty again, a text no longer shows it. */
export async function expectNameCleared(page: Page, name: string): Promise<void> {
  const field = preview(page).getByRole("textbox", { name: "Имя" });
  if ((await field.count()) > 0) await expect(field).toHaveValue("");
  else await expect(preview(page).getByText(name, { exact: true })).toHaveCount(0);
}

/** Opens a fresh Agent page of the kit whose /prompt answers after `change`, and sends the prompt. */
export async function ask(
  page: Page,
  id: string,
  change: (reply: Reply, ordinal: number) => Reply | undefined,
) {
  await page.unrouteAll({ behavior: "wait" });
  await openAgentOf(page, id);
  const { sent } = await tamper(page, change);
  await sendPrompt(page, PROMPT);
  return sent;
}
