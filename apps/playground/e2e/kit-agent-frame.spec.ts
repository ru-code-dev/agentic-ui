import { expect, type Page } from "@playwright/test";
import { lastTurn, preview, PROMPT, sendPrompt } from "../../../scripts/e2e/agent.ts";
import { previewFrame } from "../../../scripts/e2e/workspace.ts";
import { openWorkspaceOf } from "./support/kit-pages.ts";
import { kitTest, openAgentOf } from "./support/kits.ts";

// The Agent page's preview is the Workspace's device frame: the kit's /preview document in an iframe, under a
// header with the device select and zoom to fit; the kit's page file owns everything inside it.

const viewport = (page: Page) => page.getByTestId("device-viewport");
/** What the document of a preview frame holds around the result, and how its page is set. */
const around = (frame: ReturnType<typeof preview>) =>
  frame.locator("body").evaluate((body) => ({
    children: [...(body.querySelector("#root")?.children ?? [])]
      .filter((child) => child.tagName !== "STYLE")
      .map((child) => child.getAttribute("data-testid")),
    margin: getComputedStyle(body).margin,
    padding: getComputedStyle(body).padding,
    banner: document.querySelector("[data-testid=preview-error]") !== null,
  }));

const pick = async (page: Page, device: string) => {
  await page.getByRole("combobox", { name: "Device" }).click();
  await page.getByRole("option", { name: new RegExp(`^${device}`) }).click();
};

kitTest(
  "[P8-agent-page, PG-05] the Agent preview is the device frame with a header: the device select resizes it, zoom to fit scales it",
  async (page, id) => {
    await openAgentOf(page, id);
    await sendPrompt(page, PROMPT);
    await expect(lastTurn(page).getByTestId("turn-status")).toHaveText("Интерфейс готов");
    const frame = page.getByTestId("agent-preview").getByTestId("device-frame");
    await expect(frame, id).toBeVisible();
    await expect(
      page.getByTestId("agent-preview").getByRole("button", { name: "Zoom to fit" }),
    ).toBeVisible();

    await pick(page, "iPhone SE");
    await expect(viewport(page)).toHaveAttribute("data-width", "375");
    await expect(page.getByTestId("device-size")).toHaveText("375×667");
    await expect
      .poll(
        () =>
          preview(page)
            .locator("body")
            .evaluate(() => innerWidth),
        { message: id },
      )
      .toBe(375);
    await pick(page, "iPad 768");
    await expect(viewport(page)).toHaveAttribute("data-width", "768");
    await expect
      .poll(() =>
        preview(page)
          .locator("body")
          .evaluate(() => innerWidth),
      )
      .toBe(768);

    const fit = page.getByRole("button", { name: "Zoom to fit" });
    const drawn = () => viewport(page).evaluate((node) => node.getBoundingClientRect().width);
    await expect(fit, `${id}: fitting to the pane is on by default`).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    const fitted = await drawn();
    await fit.click();
    await expect(fit).toHaveAttribute("aria-pressed", "false");
    await expect.poll(drawn, { message: `${id}: full size` }).toBeGreaterThan(fitted);
    await fit.click();
    await expect.poll(drawn, { message: `${id}: fitted again` }).toBe(fitted);
    await expect(preview(page).getByText("Заявка на карту")).toBeVisible();
  },
);

kitTest(
  "[P8-agent-page] the Agent preview and the Workspace preview hold nothing but the kit's page file around the result, and no banner",
  async (page, id) => {
    await openAgentOf(page, id);
    await sendPrompt(page, PROMPT);
    await expect(lastTurn(page).getByTestId("turn-status")).toHaveText("Интерфейс готов");
    await expect(preview(page).getByText("Заявка на карту")).toBeVisible();
    const inAgent = await around(preview(page));
    expect(inAgent, `${id}: the agent frame`).toEqual({
      children: ["preview-root"],
      margin: "0px",
      padding: "0px",
      banner: false,
    });
    await openWorkspaceOf(page, id);
    expect(await around(previewFrame(page)), `${id}: the workspace frame`).toEqual(inAgent);
  },
);
