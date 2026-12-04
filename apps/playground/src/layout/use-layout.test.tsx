import type { KitSettings } from "@agentic-ui/kit-settings";
import { render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it } from "vite-plus/test";
import { KITS } from "../kits.ts";
import { layoutOf } from "./use-layout.ts";

const [atomic] = KITS;
const Own = () => <p>мой пузырь</p>;
const Marked = ({ children }: { children: ReactNode }) => (
  <div data-testid="kit-provider">{children}</div>
);
const bare: KitSettings = { ...atomic, Provider: Marked };
const { layout: _own, ...withoutLayout } = bare;
const plainKit: KitSettings = withoutLayout;

describe("the kit's layout files", () => {
  it("the same pieces come back for the same kit", () => {
    expect(layoutOf(plainKit)).toBe(layoutOf(plainKit));
  });

  it("a kit's own pieces are used as they are", () => {
    expect(layoutOf(atomic)).toEqual(atomic.layout);
  });

  it("a kit that leaves a piece out gets the plain one: its provider around the result, a bubble, a message column", () => {
    const { PreviewPage, ChatContainer, Bubble } = layoutOf(plainKit);
    render(
      <PreviewPage>
        <span>результат</span>
      </PreviewPage>,
    );
    expect(screen.getByTestId("kit-provider").textContent).toBe("результат");
    expect(screen.getByTestId("preview-root").textContent).toBe("результат");
    render(
      <ChatContainer
        empty={false}
        busy
        Scroll={({ children }) => <section>{children}</section>}
        emptyHint={<p>подсказка</p>}
        endRef={() => {}}
      >
        <Bubble role="user" testId="mine">
          привет
        </Bubble>
      </ChatContainer>,
    );
    expect(screen.getByTestId("mine").style.alignSelf).toBe("flex-end");
    expect(screen.getByTestId("host-busy").getAttribute("data-role")).toBe("assistant");
    expect(screen.queryByText("подсказка")).toBeNull();
  });

  it("an empty plain chat container shows the hint and hides the column", () => {
    const { ChatContainer } = layoutOf({ ...plainKit });
    render(
      <ChatContainer
        empty
        busy={false}
        Scroll={({ children }) => <section>{children}</section>}
        emptyHint={<p>подсказка</p>}
        endRef={() => {}}
      >
        <span />
      </ChatContainer>,
    );
    expect(screen.getByText("подсказка")).toBeTruthy();
    expect(screen.getByTestId("host-messages").style.display).toBe("none");
  });

  it("a kit with one own piece keeps the plain ones for the rest", () => {
    const kit: KitSettings = { ...plainKit, layout: { Bubble: Own } };
    const layout = layoutOf(kit);
    expect(layout.Bubble).toBe(Own);
    expect(layout.PreviewPage).not.toBe(atomic.layout?.PreviewPage);
  });
});
