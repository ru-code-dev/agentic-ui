import type { A2uiMessage } from "@a2ui/web_core/v0_9";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { A2UISurface, validate } from "atomic-a2ui";
import { describe, expect, it, vi } from "vite-plus/test";
import { compositionDemos, mockRules } from "../src/demos.ts";
import { LightProvider } from "../src/light-provider.tsx";

const demo = (id: string) => {
  const found = compositionDemos.find((candidate) => candidate.id === id);
  if (found === undefined) throw new Error(`no demo ${id}`);
  return found;
};

const model = (id: string) =>
  (
    demo(id).messages as { updateDataModel?: { path: string; value: Record<string, unknown> } }[]
  ).find((message) => message.updateDataModel?.path === "/")?.updateDataModel?.value ?? {};

const depth = (value: unknown): number =>
  typeof value === "object" && value !== null
    ? 1 + Math.max(0, ...Object.values(value).map(depth))
    : 0;

const lists = (value: unknown): unknown[][] =>
  Array.isArray(value)
    ? [value, ...value.flatMap(lists)]
    : typeof value === "object" && value !== null
      ? Object.values(value).flatMap(lists)
      : [];

const bindings = (value: unknown): string[] =>
  typeof value === "object" && value !== null
    ? Object.entries(value).flatMap(([key, child]) =>
        key === "path" && typeof child === "string" ? [child] : bindings(child),
      )
    : [];

const mount = (id: string, onAction = vi.fn()) => {
  render(
    <LightProvider>
      <A2UISurface data={demo(id).messages as A2uiMessage[]} onAction={onAction} />
    </LightProvider>,
  );
  return onAction;
};

describe.each(["05-order-checkout", "06-project-team"])("complex data model demo %s", (id) => {
  it("is valid and holds nested objects, a list rendered through a template, bound values and a bound action context", () => {
    expect(validate(demo(id).messages).ok).toBe(true);
    expect(depth(model(id))).toBeGreaterThanOrEqual(3);
    expect(lists(model(id)).some((list) => list.length >= 3)).toBe(true);
    const text = JSON.stringify(demo(id).messages);
    expect(text).toContain('"componentId"');
    expect(bindings(demo(id).messages).length).toBeGreaterThanOrEqual(10);
    expect(text).toMatch(/"context":\{[^}]*\{"path"/);
  });

  it("has a mock rule for its action that updates the data model of its surface", () => {
    const event = /"name":"([a-z-]+)","context"/.exec(JSON.stringify(demo(id).messages))?.[1];
    const rule = mockRules.find((candidate) => candidate.event === event);
    expect(rule, event).toBeDefined();
    expect(JSON.stringify(rule?.messages)).toContain("updateDataModel");
  });
});

describe("the order demo", () => {
  it("shows the bound values and one row per item of the list, and sends the order's data with its action", async () => {
    const onAction = mount("05-order-checkout");
    expect(screen.getByText("Анна Иванова")).toBeTruthy();
    expect(screen.getByText("ул. Тверская, 7")).toBeTruthy();
    expect(screen.getByText("Ожидает подтверждения")).toBeTruthy();
    for (const title of ["Кофе в зёрнах", "Фильтры для кофеварки", "Чайник стеклянный"])
      expect(screen.getByText(title)).toBeTruthy();
    expect(screen.getAllByText("2 340 ₽").length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole("button", { name: "Подтвердить заказ" }));
    await waitFor(() => expect(onAction).toHaveBeenCalledTimes(1));
    expect(onAction.mock.calls[0]?.[0]).toMatchObject({
      name: "confirm-order",
      surfaceId: "order-checkout",
      context: { orderId: "A-1042", customer: "Анна Иванова", pay: "2 340 ₽" },
    });
  });
});

describe("the team demo", () => {
  it("draws a row per member with the member's nested contact and sends that member's data with the row's button", async () => {
    const onAction = mount("06-project-team");
    expect(screen.getByText("Мобильное приложение 2.0")).toBeTruthy();
    for (const email of ["m.orlova@example.com", "i.belov@example.com", "s.lebedeva@example.com"])
      expect(screen.getByText(email)).toBeTruthy();
    const buttons = screen.getAllByRole("button", { name: "Связаться" });
    expect(buttons).toHaveLength(3);
    const row = buttons[1]?.closest("div")?.parentElement as HTMLElement;
    expect(within(row).getByText("Игорь Белов")).toBeTruthy();
    fireEvent.click(buttons[1] as HTMLElement);
    await waitFor(() => expect(onAction).toHaveBeenCalledTimes(1));
    expect(onAction.mock.calls[0]?.[0]).toMatchObject({
      name: "contact-member",
      context: {
        name: "Игорь Белов",
        email: "i.belov@example.com",
        phone: "+7 900 444-55-66",
        projectOwner: "p.smirnov@example.com",
      },
    });
  });
});
