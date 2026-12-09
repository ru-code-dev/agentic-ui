import type { A2uiMessage } from "@a2ui/web_core/v0_9";
import { screen } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import { validate } from "atomic-a2ui";
import { componentDemos, compositionDemos, mockRules } from "../src/demos.ts";
import { componentDocs } from "../src/docs.ts";
import { carriedTexts, shownTexts } from "./support/data.ts";
import { renderData } from "./support/render.tsx";

const ALL = [...componentDemos, ...compositionDemos];

describe("component demos", () => {
  it("[ATOMIC-R17] has exactly one demo per component, its file named like the component's folder (lower-case words, the URL segment)", () => {
    expect(componentDemos.map((demo) => demo.id).toSorted()).toEqual(
      componentDocs()
        .map((doc) => doc.slug)
        .toSorted(),
    );
    for (const demo of componentDemos) expect(demo.id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
  });

  it("lists the compositions in the order of their files", () => {
    expect(compositionDemos.map((demo) => demo.id)).toEqual(
      compositionDemos.map((demo) => demo.id).toSorted(),
    );
  });

  it("lists the component demos in id order, as the registry sorts the folders (`text` before `text-field`)", () => {
    const ids = componentDemos.map((demo) => demo.id);
    expect(ids).toEqual(ids.toSorted((a, b) => a.localeCompare(b)));
  });
});

describe.each(ALL)("demo $id", (demo) => {
  it("describes itself", () => {
    expect(demo.name).not.toBe("");
    expect(demo.description).not.toBe("");
  });

  it("passes validate", () => {
    const verdict = validate(demo.messages);
    expect(verdict.ok ? [] : verdict.errors).toEqual([]);
  });

  it("renders every text and label its components carry, literal or bound to its data: as text, as a field's value or as its accessible name", () => {
    renderData(demo.messages as A2uiMessage[]);
    const shown = shownTexts(demo.messages);
    expect(shown).toHaveLength(carriedTexts(demo.messages));
    for (const text of shown)
      expect(
        screen.queryAllByText(text).length +
          screen.queryAllByDisplayValue(text).length +
          screen.queryAllByLabelText(text).length,
        text,
      ).toBeGreaterThan(0);
  });
});

const actionNames = (messages: readonly unknown[]): string[] =>
  (messages as { updateComponents?: { components: { action?: { event: { name: string } } }[] } }[])
    .flatMap((message) => message.updateComponents?.components ?? [])
    .flatMap((component) => component.action?.event.name ?? []);

describe("mock rules", () => {
  it("answer the actions of the compositions with valid updates of their surfaces", () => {
    const events = new Set(compositionDemos.flatMap((demo) => actionNames(demo.messages)));
    for (const demo of compositionDemos)
      for (const name of actionNames(demo.messages))
        expect(
          mockRules.some((rule) => rule.event === name),
          `${demo.id}: ${name}`,
        ).toBe(true);
    for (const rule of mockRules) {
      const replies = mockRules.flatMap((other) => actionNames(other.messages));
      expect(events.has(rule.event) || replies.includes(rule.event), rule.id).toBe(true);
      const surfaceId = JSON.stringify(rule.messages).match(/"surfaceId":"([^"]+)"/)?.[1];
      const demo = compositionDemos.find((candidate) =>
        JSON.stringify(candidate.messages).includes(`"surfaceId":"${surfaceId}"`),
      );
      const verdict = validate([...(demo?.messages ?? []), ...rule.messages]);
      expect(verdict.ok ? [] : verdict.errors, rule.id).toEqual([]);
    }
  });
});
