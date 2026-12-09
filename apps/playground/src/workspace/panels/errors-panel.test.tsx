import { render, screen } from "@testing-library/react";
import { atomicKit } from "atomic-a2ui-playground";
import { describe, expect, it, vi } from "vite-plus/test";
import type { Analysis } from "../use-analysis.ts";
import { ErrorsPanel } from "./errors-panel.tsx";

vi.mock("../../state/use-kit.ts", () => ({ useKit: () => atomicKit }));

const analysis = (patch: Partial<Analysis>): Analysis => ({
  parse: { ok: true, messages: [], format: "array" },
  issue: undefined,
  empty: false,
  ...patch,
});

describe("the Errors panel without errors [PG-09]", () => {
  it("says the editor is empty for an empty buffer, never that the JSON parses", () => {
    render(
      <ErrorsPanel
        analysis={analysis({
          parse: { ok: false, error: { message: "The editor is empty", line: 1, column: 1 } },
          empty: true,
        })}
        previewErrors={[]}
      />,
    );
    expect(screen.getByText("Nothing to check yet")).toBeTruthy();
    expect(screen.getByText(/The editor is empty/)).toBeTruthy();
    expect(screen.queryByText(/parses/)).toBeNull();
  });

  it("says the JSON parses and renders cleanly for text that does", () => {
    render(<ErrorsPanel analysis={analysis({})} previewErrors={[]} />);
    expect(screen.getByText("No errors")).toBeTruthy();
    expect(screen.getByText(/The JSON parses/)).toBeTruthy();
  });
});
