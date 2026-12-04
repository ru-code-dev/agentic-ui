import { render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it } from "vite-plus/test";
import { atomicKit } from "../src/kit.ts";
import { Bubble } from "../src/layout/bubble.tsx";
import { ChatContainer } from "../src/layout/chat-container.tsx";
import { layout } from "../src/layout/index.ts";
import { PreviewPage } from "../src/layout/preview-page.tsx";

const Scroll = ({ children, fill }: { children: ReactNode; fill: boolean }) => (
  <div data-testid="scroll" data-fill={fill}>
    {children}
  </div>
);

const container = (over: { empty?: boolean; busy?: boolean } = {}) =>
  render(
    <ChatContainer
      empty={over.empty ?? false}
      busy={over.busy ?? false}
      Scroll={Scroll}
      emptyHint={<p>подсказка</p>}
      endRef={() => {}}
    >
      <span>сообщение</span>
    </ChatContainer>,
  );

describe("the kit's layout files", () => {
  it("are the three pieces of the atomic kit", () => {
    expect(atomicKit.layout).toBe(layout);
    expect(layout).toEqual({ PreviewPage, ChatContainer, Bubble });
  });

  it("a bubble puts the user on the right and the assistant on the left, each with its own fill", () => {
    render(
      <>
        <Bubble role="user" testId="mine">
          мой
        </Bubble>
        <Bubble role="assistant" testId="theirs">
          чужой
        </Bubble>
      </>,
    );
    const mine = screen.getByTestId("mine");
    const theirs = screen.getByTestId("theirs");
    expect(mine.getAttribute("data-role")).toBe("user");
    expect(mine.style.alignSelf).toBe("flex-end");
    expect(theirs.getAttribute("data-role")).toBe("assistant");
    expect(theirs.style.alignSelf).toBe("flex-start");
    expect(mine.style.background).not.toBe(theirs.style.background);
  });

  it("the page CSS zeroes the margin and padding of html and body and the page holds the result in a stack", () => {
    render(
      <PreviewPage>
        <span>результат</span>
      </PreviewPage>,
    );
    const css = [...document.querySelectorAll("style")].map((style) => style.textContent).join("");
    expect(css).toMatch(/html, body \{ margin: 0; padding: 0; \}/);
    const root = screen.getByTestId("preview-root");
    expect(root.style.flexDirection).toBe("column");
    expect(root.style.padding).toBe("16px");
    expect(root.textContent).toBe("результат");
  });

  it("the chat container shows the messages in its column inside the playground's scroll area, with the end marker", () => {
    const { container: dom } = container();
    expect(screen.getByTestId("scroll").getAttribute("data-fill")).toBe("false");
    const column = screen.getByTestId("host-messages");
    expect(column.style.display).toBe("flex");
    expect(column.textContent).toBe("сообщение");
    expect(dom.querySelector("[data-chat-end]")).not.toBeNull();
    expect(screen.queryByText("подсказка")).toBeNull();
    expect(screen.queryByTestId("host-busy")).toBeNull();
  });

  it("an empty chat shows the hint and hides the column; a busy one shows the busy line as the assistant's bubble", () => {
    const empty = container({ empty: true, busy: true });
    expect(screen.getByText("подсказка")).toBeTruthy();
    expect(screen.getByTestId("scroll").getAttribute("data-fill")).toBe("true");
    expect(screen.getByTestId("host-messages").style.display).toBe("none");
    const busy = screen.getByTestId("host-busy");
    expect(busy.getAttribute("data-role")).toBe("assistant");
    expect(busy.querySelector(".chakra-spinner")).not.toBeNull();
    expect(busy.textContent).toBe("Хост ждёт ответа…");
    empty.unmount();
  });
});

describe("the assistant's bubble shows Markdown, the user's stays plain text", () => {
  const text = [
    "Готово: **4 человека**, *без* пропусков, поле `client.message`.",
    "",
    "- первый",
    "- второй",
    "",
    "строка раз",
    "строка два",
    "",
    "[доки](https://example.com/docs) [ловушка](javascript:alert(1))",
  ].join("\n");

  it("renders bold, italics, inline code, a list, a line break and a safe link", () => {
    render(<Bubble role="assistant">{text}</Bubble>);
    const bubble = document.querySelector('[data-role="assistant"]') as HTMLElement;
    expect(bubble.querySelector("strong")?.textContent).toBe("4 человека");
    expect(bubble.querySelector("em")?.textContent).toBe("без");
    expect(bubble.querySelector("code")?.textContent).toBe("client.message");
    expect([...bubble.querySelectorAll("li")].map((item) => item.textContent)).toEqual([
      "первый",
      "второй",
    ]);
    expect(bubble.querySelectorAll("br")).toHaveLength(1);
    const docs = screen.getByRole("link", { name: "доки" });
    expect(docs.getAttribute("href")).toBe("https://example.com/docs");
    expect(docs.getAttribute("target")).toBe("_blank");
    expect(docs.getAttribute("rel")).toBe("noopener noreferrer");
    expect(bubble.textContent).not.toMatch(/\*\*|`/);
  });

  it("shows raw HTML as text, drops an image and gives a javascript: link no address", () => {
    render(
      <Bubble role="assistant">
        {`<b id="raw">сырой</b> <script>boom()</script> ![картинка](https://example.com/p.png)\n\n${text}`}
      </Bubble>,
    );
    const bubble = document.querySelector('[data-role="assistant"]') as HTMLElement;
    expect(bubble.querySelector("#raw, script, img")).toBeNull();
    expect(bubble.textContent).toContain('<b id="raw">сырой</b>');
    expect(screen.getByText("ловушка").closest("a")?.getAttribute("href") ?? "").not.toMatch(
      /javascript/i,
    );
  });

  it("keeps the user's text as typed, line breaks kept", () => {
    render(<Bubble role="user">{"**не жирный**\nвторая строка"}</Bubble>);
    const bubble = document.querySelector('[data-role="user"]') as HTMLElement;
    expect(bubble.textContent).toBe("**не жирный**\nвторая строка");
    expect(bubble.querySelector("strong")).toBeNull();
    expect(bubble.style.whiteSpace).toBe("pre-wrap");
  });

  it("leaves an assistant bubble that holds elements, not text, as it is", () => {
    render(
      <Bubble role="assistant" testId="busy">
        <span>**ждёт**</span>
      </Bubble>,
    );
    expect(screen.getByTestId("busy").innerHTML).toBe("<span>**ждёт**</span>");
  });
});
