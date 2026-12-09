import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { HostAction, HostChat, HostMessage, HostTextPart } from "@agentic-ui/kit-settings";
import { useState } from "react";
import { describe, expect, it, vi } from "vite-plus/test";
import { integrations } from "../src/integrations.ts";
import { atomicScript } from "../src/script.ts";
import { expectCaughtRenderError } from "./support/console.ts";
import { actionsOf, shownTexts, surfacesOf } from "./support/data.ts";
import { CONTAINER, TEXTUAL } from "./support/sample.ts";

const SLUGS = ["byo-chat", "byo-chat-store"];

const bySlug = (slug: string) => {
  const integration = integrations.find((candidate) => candidate.slug === slug);
  if (integration?.kind !== "host-chat") throw new Error(`no host chat ${slug}`);
  return integration;
};

function RegularMessage({ role, part }: { role: HostMessage["role"]; part: HostTextPart }) {
  return <p data-role={role}>{part.text}</p>;
}

let replies = 0;
const reply = (text: string, data?: unknown): HostMessage => ({
  id: `a${++replies}`,
  role: "assistant",
  parts: [{ type: "text", text }, ...(data === undefined ? [] : [{ type: "a2ui", data } as const])],
});

/** The host's chat as a static history: what the shell's plumbing hands the integration. */
function Host({ slug, history }: { slug: string; history: readonly HostMessage[] }) {
  const { Demo } = bySlug(slug);
  const [messages, setMessages] = useState(history);
  const chat: HostChat = {
    messages,
    busy: false,
    send: () => {},
    sendAction: actions,
    notify: (text) => setMessages((all) => [...all, reply(text)]),
  };
  return <Demo chat={chat} RegularMessage={RegularMessage} />;
}

const actions = vi.fn<(action: HostAction) => void>();
const script = atomicScript();
const card = script({ kind: "prompt", text: "Карточка запроса" }).messages ?? [];
const offered = actionsOf(card);
const confirmed =
  script({ kind: "action", name: "confirm", surfaceId: "request", context: {}, dataModel: {} })
    .messages ?? [];
const standalone = atomicScript(bySlug("byo-chat").scriptOptions);
const ownCard = standalone({ kind: "prompt", text: "Карточка запроса" }).messages ?? [];
const ownConfirmed =
  standalone({
    kind: "action",
    name: "confirm",
    surfaceId: "request-1",
    context: {},
    dataModel: {},
  }).messages ?? [];
const asked: HostMessage = {
  id: "u1",
  role: "user",
  parts: [{ type: "text", text: "покажи карточку" }],
};

describe("atomic integrations", () => {
  it("are host chats: one without a store and one with it, each with its own source text", () => {
    expect(integrations.map((integration) => [integration.slug, integration.kind])).toEqual(
      SLUGS.map((slug) => [slug, "host-chat"]),
    );
    expect(bySlug("byo-chat").source).toContain("validate(part.data)");
    expect(bySlug("byo-chat").source).not.toContain("A2UIStore");
    expect(bySlug("byo-chat-store").source).toContain("<A2UIStore>");
    expect(bySlug("byo-chat-store").source).toContain("useA2UIStore()");
    for (const slug of SLUGS) expect(bySlug(slug).source).not.toMatch(/fetch|chatId|useState/);
  });

  it.each(SLUGS)(
    "%s: renders the host's texts as its bubbles and a validated reply as a surface (its texts, bound or literal) whose button goes to chat.sendAction",
    async (slug) => {
      actions.mockClear();
      render(<Host slug={slug} history={[asked, reply("Вот карточка запроса.", card)]} />);
      expect(screen.getByText("покажи карточку").getAttribute("data-role")).toBe("user");
      expect(screen.getByText("Вот карточка запроса.").getAttribute("data-role")).toBe("assistant");
      for (const text of shownTexts(card))
        expect(screen.getAllByText(text).length).toBeGreaterThan(0);
      for (const [pressed, { label, name, surfaceId }] of offered.entries()) {
        fireEvent.click(screen.getAllByRole("button", { name: label })[0] as HTMLElement);
        await waitFor(() => expect(actions).toHaveBeenCalledTimes(pressed + 1));
        expect(actions.mock.calls[pressed]?.[0]).toMatchObject({ surfaceId, name });
      }
    },
  );

  it("byo-chat-store: a later reply updates the earlier surface in place", () => {
    render(
      <Host
        slug="byo-chat-store"
        history={[
          asked,
          reply("Вот карточка запроса.", card),
          reply("Запрос подтверждён.", confirmed),
        ]}
      />,
    );
    const after = shownTexts([...card, ...confirmed]);
    expect(after).not.toEqual(shownTexts(card));
    for (const text of after) expect(screen.getAllByText(text).length, text).toBeGreaterThan(0);
    for (const text of shownTexts(card).filter((value) => !after.includes(value)))
      expect(screen.queryByText(text), text).toBeNull();
    for (const { label } of offered)
      expect(screen.getAllByRole("button", { name: label })).toHaveLength(1);
    expect(screen.getByText("Запрос подтверждён.")).toBeTruthy();
  });

  it("byo-chat: the scripted confirmation is a new card beside the first one, no error", () => {
    expect(bySlug("byo-chat").scriptOptions).toEqual({ updateInPlace: false });
    expect(bySlug("byo-chat-store").scriptOptions).toBeUndefined();
    render(
      <Host
        slug="byo-chat"
        history={[
          asked,
          reply("Вот карточка запроса.", ownCard),
          reply("Запрос подтверждён.", ownConfirmed),
        ]}
      />,
    );
    expect(screen.queryByRole("alert")).toBeNull();
    expect(surfacesOf(ownConfirmed)).not.toEqual(surfacesOf(ownCard));
    for (const text of [...shownTexts(ownCard), ...shownTexts(ownConfirmed)])
      expect(screen.getAllByText(text).length, text).toBeGreaterThan(0);
    const both = [...actionsOf(ownCard), ...actionsOf(ownConfirmed)];
    for (const { label } of both)
      expect(screen.getAllByRole("button", { name: label })).toHaveLength(
        both.filter((action) => action.label === label).length,
      );
  });

  it("byo-chat: a reply cannot update a surface of another reply; validate says so without naming a store", () => {
    render(
      <Host
        slug="byo-chat"
        history={[
          asked,
          reply("Вот карточка запроса.", card),
          reply("Запрос подтверждён.", confirmed),
        ]}
      />,
    );
    const refused = screen.getByRole("alert");
    expect(refused.textContent).toContain("Интерфейс не прошёл проверку");
    expect(refused.textContent).toContain(`'${surfacesOf(card)[0]}'`);
    expect(refused.textContent).not.toContain("not in the store");
    for (const text of shownTexts(card))
      expect(screen.getAllByText(text).length).toBeGreaterThan(0);
  });

  it.each(SLUGS)(
    "%s: a reply atomic cannot draw (the 101st template item binds text to an object, past what any validator walks) shows the failure instead and tells the host",
    async (slug) => {
      const data = [
        { version: "v0.9", createSurface: { surfaceId: "s", catalogId: "urn:atomic-a2ui:v1" } },
        {
          version: "v0.9",
          updateComponents: {
            surfaceId: "s",
            components: [
              {
                id: "root",
                component: CONTAINER,
                children: { componentId: "row", path: "/items" },
              },
              { id: "row", component: TEXTUAL, text: { path: "name" } },
            ],
          },
        },
        {
          version: "v0.9",
          updateDataModel: {
            surfaceId: "s",
            path: "/items",
            value: [
              ...Array.from({ length: 100 }, (_, i) => ({ name: `n${i}` })),
              { name: { a: 1 } },
            ],
          },
        },
      ];
      render(<Host slug={slug} history={[reply("вот текст", data)]} />);
      expect((await screen.findAllByText(/Интерфейс не показан/)).length).toBe(2);
      expectCaughtRenderError();
      expect(screen.getByText("вот текст")).toBeTruthy();
    },
  );

  it.each(SLUGS)("%s: a reply whose UI the catalog rejects is shown as a check failure", (slug) => {
    const data = [
      { version: "v0.9", createSurface: { surfaceId: "s", catalogId: "urn:atomic-a2ui:v1" } },
      {
        version: "v0.9",
        updateComponents: { surfaceId: "s", components: [{ id: "root", component: "Nope" }] },
      },
    ];
    render(<Host slug={slug} history={[reply("вот", data)]} />);
    expect(screen.getByRole("alert").textContent).toContain("Интерфейс не прошёл проверку");
  });
});
