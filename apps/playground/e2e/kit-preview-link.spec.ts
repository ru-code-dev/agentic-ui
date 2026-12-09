import { expect } from "@playwright/test";
import { expectRendered, openWorkspaceOf } from "./support/kit-pages.ts";
import { editorMessages, kitTest, visibleTexts } from "./support/kits.ts";

// A /preview share link (a hash that carries the messages), broken or truncated, in the page that owns the frame and alone in a tab.

kitTest(
  "[A4-17, FX-07] a broken /preview share link is reported to the page that owns the frame; a lone tab (no frame, no opener) shows a short error of its own and nothing the link did not carry",
  async (page, id) => {
    await openWorkspaceOf(page, id);
    const shown = visibleTexts(await editorMessages(page));
    expect(shown.length, `${id}: the workspace has content to leak`).toBeGreaterThan(0);
    for (const hash of ["#not-base64!!", "#AAAA", "#q1YqSUxPLVKyMjTQUcrJz0vVKy5JLCkF8hNTUoqUagE"]) {
      await page.reload();
      // ATOMIC-R17: the reload is at the demo's own URL and renders it again; wait for that render (it clears the errors).
      await expect(page.getByTestId("editor-status")).toHaveText("Valid");
      await expectRendered(page, await editorMessages(page));
      await page.evaluate(() => {
        const seen: Array<{ type?: string; previewId?: string; message?: string }> = [];
        new BroadcastChannel("agentic-ui:preview").addEventListener("message", (event) =>
          seen.push((event.data as { message: (typeof seen)[number] }).message),
        );
        Reflect.set(window, "seenOnChannel", seen);
      });
      const url = `/preview?kit=${id}${hash}`;
      const tab = await page.context().newPage();
      await tab.goto(url);
      await expect(tab.getByTestId("preview-root"), id).toBeAttached();
      await expect(tab.getByTestId("preview-error"), id).toContainText(
        "Ссылка на превью повреждена или обрезана",
      );
      await expect(page.getByTestId("errors-panel"), id).toContainText(
        "Ссылка на превью повреждена",
      );
      await page.keyboard.press("ControlOrMeta+Enter"); // the workspace re-renders: a lone tab must not follow it
      await tab.waitForTimeout(300);
      const error = await tab.getByTestId("preview-error").innerText();
      expect(error, `${id}: no raw browser exception`).not.toMatch(/atob|Failed to execute|JSON/);
      expect(await tab.locator("body").innerText(), `${id}: only the error`).toBe(error);
      for (const text of shown) await expect(tab.getByText(text, { exact: false })).toHaveCount(0);
      const seen = await page.evaluate(
        () =>
          Reflect.get(window, "seenOnChannel") as Array<{
            type?: string;
            previewId?: string;
            message?: string;
          }>,
      );
      const lone = seen.find((message) =>
        message.message?.startsWith("Ссылка на превью"),
      )?.previewId;
      expect(lone, `${id}: the lone tab reported its error`).toBeDefined();
      expect(
        seen.filter((message) => message.type === "hello" && message.previewId === lone),
        `${id}: a lone tab never asks the app for content`,
      ).toEqual([]);
      await tab.close();
      const [opened] = await Promise.all([
        page.waitForEvent("popup"),
        page.evaluate((target) => void window.open(target, "_blank"), url),
      ]);
      await expect(opened.getByTestId("preview-root"), id).toBeAttached();
      await expect(opened.getByTestId("preview-error"), id).toHaveCount(0);
      await opened.close();
    }
  },
);
