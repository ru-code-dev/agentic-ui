import { expect } from "@playwright/test";
import { previewFrame } from "../../../scripts/e2e/workspace.ts";
import { kitTest } from "./support/kits.ts";
import { openFreshWorkspaceOf, setEditorText, workspaceCatalog } from "./support/surfaces.ts";

// The frame's page has no CSS reset: the spacing tokens of a reply must be the whole distance between elements.

const GAP_PX = 8;
const TEXTS = ["First title", "Second text", "Third caption"];

kitTest(
  "[AR5-01] in the device frame a column with gap 2 puts exactly 8px between its text blocks, and no rendered element carries a margin the reply did not ask for",
  async (page, id) => {
    await openFreshWorkspaceOf(page, id);
    const catalogId = await workspaceCatalog(page);
    const [title, text, caption] = TEXTS;
    await setEditorText(
      page,
      JSON.stringify([
        { version: "v0.9", createSurface: { surfaceId: "spacing", catalogId } },
        {
          version: "v0.9",
          updateComponents: {
            surfaceId: "spacing",
            components: [
              {
                id: "root",
                component: "Flex",
                direction: "column",
                gap: "2",
                children: ["t", "x", "c", "g", "b"],
              },
              { id: "t", component: "Title", text: title },
              { id: "x", component: "Text", text },
              { id: "c", component: "Caption", text: caption },
              { id: "g", component: "Grid", columns: 2, gap: "2", children: ["g1", "g2"] },
              { id: "g1", component: "Text", text: "Cell one" },
              { id: "g2", component: "Text", text: "Cell two" },
              { id: "b", component: "Button", label: "Press me" },
            ],
          },
        },
      ]),
    );
    const frame = previewFrame(page);
    await expect(frame.getByText("Press me")).toBeVisible();
    const edges = await Promise.all(
      TEXTS.map((shown) =>
        frame.getByText(shown, { exact: true }).evaluate((node) => {
          const box = node.getBoundingClientRect();
          return { top: box.top, bottom: box.bottom };
        }),
      ),
    );
    for (const [index, edge] of edges.slice(1).entries())
      expect(
        edge.top - (edges[index]?.bottom ?? 0),
        `${id}: gap before "${TEXTS[index + 1]}"`,
      ).toBe(GAP_PX);
    const margins = await frame
      .locator("body")
      .evaluate((body) =>
        [...body.querySelectorAll("*")]
          .map((node) => ({ tag: node.tagName, margin: getComputedStyle(node).margin }))
          .filter(({ margin }) => margin !== "0px" && margin !== ""),
      );
    expect(margins, `${id}: elements with a margin`).toEqual([]);
  },
);
