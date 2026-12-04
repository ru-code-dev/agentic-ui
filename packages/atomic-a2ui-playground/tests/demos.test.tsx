import type { A2uiMessage } from "@a2ui/web_core/v0_9";
import { screen } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import { validate } from "atomic-a2ui";
import { describeComponents } from "atomic-a2ui/tooling";
import { componentDemos, compositionDemos, mockRules } from "../src/demos.ts";
import { renderData } from "./support/render.tsx";

const ALL = [...componentDemos, ...compositionDemos];

interface Declared {
  readonly updateComponents?: {
    readonly components: readonly { readonly text?: unknown; readonly label?: unknown }[];
  };
}

const literals = (messages: readonly unknown[]): string[] =>
  (messages as Declared[])
    .flatMap((message) => message.updateComponents?.components ?? [])
    .flatMap((component) => [component.text, component.label])
    .filter((value): value is string => typeof value === "string");

describe("component demos", () => {
  it("has exactly one demo per component, named like the component", () => {
    expect(componentDemos.map((demo) => demo.id).toSorted()).toEqual(
      describeComponents()
        .map((info) => info.name)
        .toSorted(),
    );
  });

  it("has complex compositions", () => {
    expect(compositionDemos.length).toBeGreaterThanOrEqual(2);
    expect(compositionDemos.map((demo) => demo.id)).toEqual(
      compositionDemos.map((demo) => demo.id).toSorted(),
    );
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

  it("renders every literal text and label of its components", () => {
    renderData(demo.messages as A2uiMessage[]);
    const shown = literals(demo.messages);
    expect(shown.length).toBeGreaterThan(0);
    for (const text of shown) expect(screen.getAllByText(text).length).toBeGreaterThan(0);
  });
});

const actionNames = (messages: readonly unknown[]): string[] =>
  (messages as { updateComponents?: { components: { action?: { event: { name: string } } }[] } }[])
    .flatMap((message) => message.updateComponents?.components ?? [])
    .flatMap((component) => component.action?.event.name ?? []);

describe("mock rules", () => {
  it("answer the actions of the compositions with valid updates of their surfaces", () => {
    expect(mockRules.length).toBeGreaterThan(0);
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
