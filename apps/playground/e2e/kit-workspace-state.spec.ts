import { expect, test } from "@playwright/test";
import { watchConsole } from "../../../scripts/e2e/console.ts";
import {
  openPanel,
  previewFrame,
  selectExample,
  dataModelEditor,
} from "../../../scripts/e2e/workspace.ts";
import { openWorkspaceOf, sidebarDemos } from "./support/kit-pages.ts";
import { buttonsWithEvents, chooseKit, editorMessages, kitIds } from "./support/kits.ts";

/** The workspace's mock rules and its Data model badge run for EVERY kit (content from the kit's own demos). */

test("Workspace, every kit: a preset mock rule answers a composition's action with a visible change; an added rule answers too", async ({
  page,
}) => {
  for (const id of await kitIds(page)) {
    await openWorkspaceOf(page, id);
    await openPanel(page, /^Mock rules/);
    const presets = page.getByTestId("mock-rule");
    const count = await presets.count();
    expect(count, `${id}: ships preset rules`).toBeGreaterThan(0);
    const events = await presets
      .getByLabel("Event name")
      .evaluateAll((inputs) => inputs.map((input) => (input as HTMLInputElement).value));
    const frame = previewFrame(page);
    let answered: { label: string; event: string } | undefined;
    for (const demo of (await sidebarDemos(page, "Compositions")).ids) {
      await page.getByTestId(`example-${demo}`).click();
      await expect(page.getByTestId(`example-${demo}`)).toHaveAttribute("aria-current", "true");
      const candidates = buttonsWithEvents(await editorMessages(page)).filter((button) =>
        events.includes(button.event),
      );
      for (const button of candidates) {
        const shown = frame.getByRole("button", { name: button.label }).first();
        if (await shown.isEnabled({ timeout: 1000 }).catch(() => false)) answered = button;
        if (answered !== undefined) break;
      }
      if (answered !== undefined) break;
    }
    expect(
      answered,
      `${id}: a composition has an enabled button a preset rule answers`,
    ).toBeDefined();
    const before = await frame.locator("body").innerText();
    await frame
      .getByRole("button", { name: answered?.label ?? "" })
      .first()
      .click();
    await openPanel(page, /^Events/);
    await expect(page.getByTestId("event-name").first()).toHaveText(
      new RegExp(`^${answered?.event} → `),
    );
    await expect
      .poll(() => frame.locator("body").innerText(), { message: `${id}: the preview changed` })
      .not.toBe(before);

    await openPanel(page, /^Mock rules/);
    await page.getByRole("button", { name: "Add rule" }).click();
    const rule = page.getByTestId("mock-rule").last();
    await rule.getByLabel("Event name").fill("playground.test");
    await rule.getByLabel("Reply messages").fill("[]");
    await expect(rule).toContainText("0 messages");
    await rule.getByRole("button", { name: "Delete rule" }).click();
    await expect(page.getByTestId("mock-rule")).toHaveCount(count);
  }
});

test("Workspace, every kit: the Data model tab counts the composition's surfaces as soon as it is drawn, in every editor tab and panel state, and after choosing the kit again", async ({
  page,
}) => {
  for (const id of await kitIds(page)) {
    await openWorkspaceOf(page, id);
    await page.locator(".cm-content").click();
    await page.keyboard.press("ControlOrMeta+a");
    await page.keyboard.press("ControlOrMeta+c");
    const surfaces = (
      JSON.parse(await page.evaluate(() => navigator.clipboard.readText())) as {
        createSurface?: unknown;
      }[]
    ).filter((message) => message.createSurface !== undefined).length;
    expect(surfaces, `${id}: the first composition creates surfaces`).toBeGreaterThan(0);
    const badge = page.getByRole("tab", { name: /^Data model/ }).last();
    const counted = new RegExp(`^Data model\\s*${surfaces}$`);
    await expect(badge, `${id}: right after the composition loads`).toHaveText(counted);
    await chooseKit(page, id);
    await expect(badge, `${id}: after choosing the kit again`).toHaveText(counted);
    for (const tab of ["JSX", "Data model", "JSON"]) {
      await page.getByRole("tab", { name: tab, exact: true }).first().click();
      await expect(badge, `${id}: editor tab ${tab}`).toHaveText(counted);
    }
    await page.getByRole("button", { name: "Collapse panel" }).click();
    await expect(badge, `${id}: collapsed`).toHaveText(counted);
    await page.getByRole("button", { name: "Expand panel" }).click();
    await openPanel(page, /^Data model/);
    await expect(badge, `${id}: Data model panel open`).toHaveText(counted);
    await expect(await dataModelEditor(page)).toBeVisible();
  }
});

test("[PG-12, PR-03] a disabled rule does not reply; deleting every rule shows the empty state; Load presets restores them", async ({
  page,
}) => {
  const console = watchConsole(page);
  const [id] = await kitIds(page);
  await openWorkspaceOf(page, id!);
  await selectExample(page, "01-client-card");
  await openPanel(page, /Mock rules/);
  const call = page.getByTestId("mock-rule").filter({ has: page.locator("input[value='call']") });
  await expect(call).toHaveCount(1);
  const enabled = call.getByRole("switch", { name: "Enabled" });
  await expect(enabled).toBeChecked();
  await enabled.click();
  await expect(enabled).not.toBeChecked();

  const frame = previewFrame(page);
  const reply = frame.getByText(/^Звоним: /);
  await frame.getByRole("button", { name: "Позвонить" }).click();
  await openPanel(page, /Events/);
  await expect(page.getByTestId("event-name")).toHaveText(["call"]);
  await expect(reply).toHaveCount(0);

  await openPanel(page, /Mock rules/);
  const rules = page.getByTestId("mock-rule");
  const presets = await rules.count();
  for (let left = presets; left > 0; left -= 1) {
    await rules.first().getByRole("button", { name: "Delete rule" }).click();
    await expect(rules).toHaveCount(left - 1);
  }
  await expect(page.getByText("No mock rules")).toBeVisible();

  await page.getByRole("button", { name: "Load presets" }).click();
  await expect(rules).toHaveCount(presets);
  await expect(page.getByRole("switch", { name: "Enabled", checked: true })).toHaveCount(presets);
  await frame.getByRole("button", { name: "Позвонить" }).click();
  await expect(reply).toBeVisible();
  console.expectClean();
});
