import { expect, type FrameLocator, type Locator, type Page } from "@playwright/test";

/** The device preview iframe (`/preview`). */
export const previewFrame = (page: Page): FrameLocator =>
  page.frameLocator("[data-testid=device-frame]");

/** Clicks a sidebar example (composition id or component name). */
export async function selectExample(page: Page, id: string): Promise<void> {
  await page.getByTestId(`example-${id}`).click();
}

/** The menu item of buffer `id` (a demo id, or `scratch` for the Workspace item). */
export const bufferItem = (page: Page, id: string): Locator => page.getByTestId(`buffer-${id}`);

/** Clicks the Reset-to-original icon of a menu item. */
export async function resetBuffer(page: Page, id: string): Promise<void> {
  await bufferItem(page, id).getByRole("button", { name: "Reset to original" }).click();
}

/** Replaces the content of the open editor (one input event, like a paste). */
export async function replaceEditorText(page: Page, text: string): Promise<void> {
  await page.locator(".cm-content").click();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.insertText(text);
}

/** The editor content as plain text. */
export const editorText = (page: Page) =>
  page.locator(".cm-content").evaluate((node) => node.textContent ?? "");

/** Opens a bottom-panel tab by name. */
export async function openPanel(page: Page, name: RegExp | string): Promise<void> {
  await page.getByRole("tab", { name }).last().click();
}

/** Opens a collapsed block of a panel (no-op for an open one); returns it. */
export async function openBlock(block: Locator): Promise<Locator> {
  await expect(block).toBeVisible();
  const header = block.locator("button[aria-expanded=false]").first();
  if ((await header.count()) > 0) await header.click();
  await expect(block.locator("button[aria-expanded=true]").first()).toBeVisible();
  return block;
}

/** The editor of a surface's data model (the first surface's without `surfaceId`): opens its block first. */
export async function dataModelEditor(page: Page, surfaceId?: string): Promise<Locator> {
  const blocks = page.getByTestId("data-model-block");
  const block =
    surfaceId === undefined
      ? blocks.first()
      : blocks.and(page.locator(`[data-surface-id="${surfaceId}"]`));
  await openBlock(block);
  return block.getByTestId("data-model-editor");
}
