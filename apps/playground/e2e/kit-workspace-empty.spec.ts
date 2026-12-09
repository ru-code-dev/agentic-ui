import { expect } from "@playwright/test";
import { openPanel, previewFrame } from "../../../scripts/e2e/workspace.ts";
import { kitTest } from "./support/kits.ts";
import {
  cityBinding,
  openFreshWorkspaceOf,
  setEditorText,
  workspaceCatalog,
} from "./support/surfaces.ts";

/** The Workspace's empty and unrenderable states run for EVERY kit: what the preview, the badge and the panels say. */

const GONE = "Nothing to render yet";

kitTest(
  "[PG-05, PG-09] a buffer the user emptied looks like a fresh one: no render, no data model, a neutral badge and an Errors text that says it is empty",
  async (page, id) => {
    await openFreshWorkspaceOf(page, id);
    const catalogId = await workspaceCatalog(page);
    await page.getByRole("link", { name: "Workspace" }).click();
    await expect(page.getByTestId("editor-status"), id).toHaveText("Empty");
    await expect(
      page.getByTestId("stale-preview"),
      `${id}: a fresh buffer has no warning`,
    ).toHaveCount(0);
    await openPanel(page, /^Errors/);
    await expect(page.getByText("Nothing to check yet"), id).toBeVisible();
    await expect(page.getByText(/The JSON parses/), `${id}: nothing to parse`).toHaveCount(0);

    await setEditorText(page, JSON.stringify(cityBinding(catalogId, "s1", "Мурманск")));
    await expect(previewFrame(page).getByText("Мурманск"), id).toBeVisible();
    await openPanel(page, /^Data model/);
    await expect(page.getByTestId("data-model-block"), id).toHaveCount(1);

    await page.locator(".cm-content").click();
    await page.keyboard.press("ControlOrMeta+a");
    await page.keyboard.press("Delete");
    await expect(page.getByTestId("editor-status"), id).toHaveText("Empty");
    await expect(
      page.getByText(GONE, { exact: true }).last(),
      `${id}: like a fresh buffer`,
    ).toBeVisible();
    await expect(page.getByText("Showing last valid render"), id).toHaveCount(0);
    await expect(page.getByTestId("stale-preview"), id).toHaveCount(0);
    await expect(
      previewFrame(page).getByText("Мурманск"),
      `${id}: the old render is gone`,
    ).toHaveCount(0);
    await expect(
      page.getByTestId("data-model-block"),
      `${id}: the Data model is empty`,
    ).toHaveCount(0);
    await openPanel(page, /^Errors/);
    await expect(page.getByText("Nothing to check yet"), id).toBeVisible();
  },
);

kitTest(
  "[PG-08] a component type the catalog does not have shows a readable not-rendered notice in the preview, never the library's [Loading root...]; Errors names the cause",
  async (page, id) => {
    await openFreshWorkspaceOf(page, id);
    const catalogId = await workspaceCatalog(page);
    await setEditorText(
      page,
      JSON.stringify([
        { version: "v0.9", createSurface: { surfaceId: "s1", catalogId } },
        {
          version: "v0.9",
          updateComponents: {
            surfaceId: "s1",
            components: [{ id: "root", component: "NoSuchComponent" }],
          },
        },
      ]),
    );
    const notice = previewFrame(page).getByTestId("surface-notice");
    await expect(notice, id).toContainText("Not rendered");
    await expect(notice).toContainText("s1");
    await expect(previewFrame(page).locator("body"), id).not.toContainText("Loading");
    await openPanel(page, /^Errors/);
    await expect(page.getByTestId("errors-panel"), id).toContainText("NoSuchComponent");
  },
);

kitTest(
  "[PG-23] /preview opened directly says what to do instead of a blank page, and says nothing inside the Workspace frame",
  async (page, id, browser) => {
    await openFreshWorkspaceOf(page, id);
    await expect(previewFrame(page).getByTestId("preview-hint"), id).toHaveCount(0);
    // A context of its own: a tab of the same context would be driven by the open Workspace through the channel.
    const lone = await browser.newContext();
    const tab = await lone.newPage();
    await tab.goto(new URL(`/preview?kit=${id}`, page.url()).href);
    await expect(tab.getByTestId("preview-hint"), id).toContainText("откройте превью из Workspace");
    await expect(tab.getByTestId("preview-error"), `${id}: a hint, not an error`).toHaveCount(0);
    await lone.close();
  },
);
