import { expect } from "@playwright/test";
import { preview } from "../../../scripts/e2e/agent.ts";
import { ask, componentsOf, nav, payloadOf, status, TITLE } from "./support/agent-kit.ts";
import { kitTest } from "./support/kits.ts";

// What the Agent page of EVERY kit does with a UI the kit may not be able to draw: a bound value of another type is
// refused by the kit's validator; one past what any validator walks reaches the renderer and never blanks the page.

kitTest(
  "a reply whose bound text holds an object is refused by the kit's validator (the server's rule) and sent back once as a repair turn; the repaired UI is shown",
  async (page, id) => {
    const sent = await ask(page, id, (reply, ordinal) => {
      if (ordinal > 1) return undefined;
      const components = componentsOf(reply);
      components[0]?.children?.push("boom");
      components.push({ id: "boom", component: "Text", text: { path: "/obj" } } as never);
      payloadOf<{ value: Record<string, unknown> }>(reply, "updateDataModel").value["obj"] = {
        a: 1,
      };
      return reply;
    });
    await expect(page.getByTestId("repair-request"), id).toBeVisible();
    await expect(status(page)).toHaveText("Интерфейс готов");
    await expect(preview(page).getByText(TITLE)).toBeVisible();
    await expect(page.getByTestId("agent-preview-errors")).toHaveCount(0);
    await expect(nav(page)).toBeVisible();
    expect(sent, id).toHaveLength(2);
    expect(String(sent[1]?.["text"]), id).toMatch(/'boom' binds 'text' to/);
    expect(sent[1]?.["repairOf"], id).toBeTruthy();
  },
);

kitTest(
  "a reply no validator can refuse at reply time (the 101st item of a template list binds text to an object) never blanks the page: the kit's UI is ready — drawn, or after the one repair turn a kit that cannot draw it asks for",
  async (page, id) => {
    const sent = await ask(page, id, (reply, ordinal) => {
      if (ordinal > 1) return undefined;
      const components = componentsOf(reply);
      components[0]?.children?.push("rows");
      components.push(
        { id: "rows", component: "Flex", children: { componentId: "row", path: "/many" } } as never,
        { id: "row", component: "Text", text: { path: "name" } } as never,
      );
      payloadOf<{ value: Record<string, unknown> }>(reply, "updateDataModel").value["many"] = [
        ...Array.from({ length: 100 }, (_, i) => ({ name: `n${i}` })),
        { name: { a: 1 } },
      ];
      return reply;
    });
    await expect(status(page), id).toHaveText("Интерфейс готов");
    await expect(preview(page).getByText(TITLE)).toBeVisible();
    await expect(page.getByTestId("agent-preview-errors")).toHaveCount(0);
    await expect(page.getByTestId("component-failed")).toHaveCount(0);
    await expect(nav(page)).toBeVisible();
    expect(sent.length, id).toBeLessThanOrEqual(2);
    if (sent.length === 2) {
      await expect(page.getByTestId("repair-request"), id).toBeVisible();
      expect(String(sent[1]?.["text"]), id).toContain("Ошибки:");
      expect(sent[1]?.["repairOf"], id).toBeTruthy();
    } else await expect(preview(page).getByText("n99"), id).toBeVisible();
  },
);
