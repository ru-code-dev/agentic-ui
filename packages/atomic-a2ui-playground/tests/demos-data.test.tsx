import type { A2uiMessage } from "@a2ui/web_core/v0_9";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { A2UISurface, validate } from "atomic-a2ui";
import { describe, expect, it, vi } from "vite-plus/test";
import { compositionDemos, mockRules } from "../src/demos.ts";
import { LightProvider } from "../src/light-provider.tsx";
import {
  actionsOf,
  bindingsOf,
  complex,
  modelOf,
  resolve,
  shownTexts,
  surfacesOf,
} from "./support/data.ts";

type Demo = (typeof compositionDemos)[number];

const complexDemos = compositionDemos.filter((demo) => complex(demo.messages));

const mount = (demo: Demo, onAction = vi.fn()) => {
  render(
    <LightProvider>
      <A2UISurface data={demo.messages as A2uiMessage[]} onAction={onAction} />
    </LightProvider>,
  );
  return onAction;
};

describe("the compositions' data", () => {
  it("binds every text and action context to a value the data model holds", () => {
    for (const demo of compositionDemos)
      for (const surfaceId of surfacesOf(demo.messages)) {
        const model = modelOf(demo.messages, surfaceId);
        for (const path of bindingsOf(demo.messages).filter((candidate) =>
          candidate.startsWith("/"),
        ))
          expect(resolve(model, undefined, path), `${demo.id}: ${path}`).toBeDefined();
      }
  });
});

describe.each(complexDemos)("complex data model demo $id", (demo) => {
  it("is valid and has a mock rule for each of its actions that updates the data model of its surface", () => {
    expect(validate(demo.messages).ok).toBe(true);
    for (const { name, surfaceId } of actionsOf(demo.messages)) {
      const rule = mockRules.find((candidate) => candidate.event === name);
      expect(rule, name).toBeDefined();
      expect(JSON.stringify(rule?.messages), name).toContain(
        `"updateDataModel":{"surfaceId":"${surfaceId}"`,
      );
    }
  });

  it("shows every value its texts bind to, one row per entry of its template list", () => {
    mount(demo);
    const texts = shownTexts(demo.messages);
    expect(texts.length).toBeGreaterThanOrEqual(10);
    for (const text of texts) expect(screen.getAllByText(text).length, text).toBeGreaterThan(0);
  });

  it("sends the data its action context binds to, from the entry of the row whose button was pressed", async () => {
    const onAction = mount(demo);
    let pressed = 0;
    for (const { label, name, surfaceId, contexts } of actionsOf(demo.messages).filter(
      (action) => action.bound,
    )) {
      const buttons = screen.getAllByRole("button", { name: label });
      expect(buttons, label).toHaveLength(contexts.length);
      for (const [index, context] of contexts.entries()) {
        expect(Object.keys(context).length, label).toBeGreaterThan(0);
        for (const value of Object.values(context)) expect(value, label).toBeDefined();
        fireEvent.click(buttons[index] as HTMLElement);
        pressed += 1;
        await waitFor(() => expect(onAction).toHaveBeenCalledTimes(pressed));
        expect(onAction.mock.calls[pressed - 1]?.[0]).toMatchObject({ name, surfaceId, context });
      }
    }
    expect(pressed).toBeGreaterThan(0);
  });
});
