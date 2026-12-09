import type { Page } from "@playwright/test";
import { replaceEditorText } from "../../../../scripts/e2e/workspace.ts";
import { catalogIdOf, openWorkspaceOf } from "./kit-pages.ts";
import { editorMessages } from "./kits.ts";

/** The surfaces a spec writes by hand name the catalog of the kit under test: the one its first demo names. */
export const workspaceCatalog = async (page: Page): Promise<string> =>
  catalogIdOf(await editorMessages(page));

/** A surface whose only component is `text`; `extra` messages (a data model, more components) follow. */
export const textSurface = (
  catalogId: string,
  text: string,
  extra: object[] = [],
  surfaceId = "custom",
) => [
  { version: "v0.9", createSurface: { surfaceId, catalogId } },
  {
    version: "v0.9",
    updateComponents: { surfaceId, components: [{ id: "root", component: "Text", text }] },
  },
  ...extra,
];

/** A surface that shows `/info/city` from its own data model. */
export const cityBinding = (catalogId: string, surfaceId: string, city: string) => [
  { version: "v0.9", createSurface: { surfaceId, catalogId } },
  { version: "v0.9", updateDataModel: { surfaceId, path: "/info", value: { city } } },
  {
    version: "v0.9",
    updateComponents: {
      surfaceId,
      components: [{ id: "root", component: "Text", text: { path: "/info/city" } }],
    },
  },
];

/** Opens the JSON tab of the workspace editor and replaces its content. */
export async function setEditorText(page: Page, text: string): Promise<void> {
  await page.getByRole("tab", { name: "JSON" }).first().click();
  await replaceEditorText(page, text);
}

/** The workspace of `id` from a clean persisted state (the first example loaded and rendered). */
export async function openFreshWorkspaceOf(page: Page, id: string): Promise<void> {
  await page.goto("/");
  await page.evaluate(() => localStorage.clear());
  await openWorkspaceOf(page, id);
}
