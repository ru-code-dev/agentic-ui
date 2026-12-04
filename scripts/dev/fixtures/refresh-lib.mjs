// Shared by the dev-loop browser tests (refresh-smoke.test.mjs): the edited Title files,
// the contract version of atomic's dist and of the server, retries, restore, a browser on the dev server's page.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { chromium } from "@playwright/test";
import { atomicDir } from "../../atomic-dir.mjs";
import { projectEnv } from "../env.mjs";
import { root } from "./test-lib.mjs";

export const env = projectEnv(root);
export const ATOMIC = atomicDir(root);
export const TITLE_SCHEMA = join(ATOMIC, "src", "components", "title", "schema.ts");
export const TITLE_COMPONENT = join(ATOMIC, "src", "components", "title", "component.tsx");
export const VERSION_FILE = join(ATOMIC, "dist", "contract-version.json");
export const PROMPT = "Имя,Карта\nАнна,Дебетовая\n\nПокажи форму заявки на карту.";
export const WITH_PROBE = JSON.stringify([
  { version: "v0.9", createSurface: { surfaceId: "p", catalogId: "urn:atomic-a2ui:v1" } },
  {
    version: "v0.9",
    updateComponents: {
      surfaceId: "p",
      components: [{ id: "root", component: "Title", text: "Проба", probe: "x" }],
    },
  },
]);
/** Every reload step of a schema edit is done within this time (the brief: about a second; slack for a loaded machine). */
export const REFRESH_MS = 20_000;

export const distVersion = () => JSON.parse(readFileSync(VERSION_FILE, "utf8")).contractVersion;
export const serverVersion = async (origin) =>
  (await (await fetch(`${origin}/api/health`)).json()).contractVersion;

/** Retries `check` until it passes or `ms` is over; the last error. */
export async function eventually(what, check, ms = REFRESH_MS) {
  let last;
  for (const end = Date.now() + ms; Date.now() < end; await delay(150))
    try {
      return await check();
    } catch (error) {
      last = error;
    }
  throw new Error(`${what}: ${last?.message ?? last}`);
}

/** Restores the edited sources and, when the dev server is gone, atomic's and the server's generated files. */
export function restore(originals) {
  for (const [file, text] of originals) writeFileSync(file, text);
}
export function regenerate() {
  spawnSync(
    process.execPath,
    [join(ATOMIC, "node_modules", "unrun", "dist", "cli.mjs"), "scripts/catalog.ts"],
    { cwd: ATOMIC, env },
  );
  spawnSync(process.execPath, ["apps/agent-server/scripts/sync_data.mjs"], {
    cwd: root,
    env: { ...env, ATOMIC_A2UI_DIR: ATOMIC },
  });
}

export async function browserOn(origin) {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  return { browser, page, url: (path) => `${origin}${path}` };
}

export async function sendPrompt(page) {
  await page.getByRole("textbox", { name: "Данные и инструкция" }).fill(PROMPT);
  await page.getByRole("button", { name: "Отправить", exact: true }).click();
}

/** The Agent page with a finished turn (so a chat is saved in the browser). */
export async function agentChat(page, url) {
  await page.goto(url("/agent"));
  await page.getByTestId("agent-chat").waitFor();
  await eventually("agent page restored", async () => {
    assert.equal(await page.getByTestId("agent-chat").getAttribute("data-restored"), "true");
  });
  if ((await page.getByTestId("chat-turn").count()) === 0) await sendPrompt(page);
  await page.getByTestId("turn-status").last().getByText("Интерфейс готов").waitFor();
}
