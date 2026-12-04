import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vite-plus/test";
import { Block } from "./block.tsx";

describe("a block", () => {
  it("is closed until its header is clicked, builds its body only while open, and copies its text", async () => {
    const user = userEvent.setup();
    render(
      <Block title="Заголовок" copy='{"a":1}' data-testid="entry">
        <p>тело</p>
      </Block>,
    );
    const header = screen.getByRole("button", { name: "Заголовок" });
    expect(header.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByText("тело")).toBeNull();
    await user.click(header);
    expect(header.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByText("тело")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Copy" }));
    expect(await navigator.clipboard.readText()).toBe('{"a":1}');
    expect(screen.getByRole("button", { name: "Copy" })).toBeTruthy();
    await user.click(header);
    expect(screen.queryByText("тело")).toBeNull();
    expect(screen.getByTestId("entry")).toBeTruthy();
  });
});
