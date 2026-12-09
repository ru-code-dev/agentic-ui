import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { ProbedNoServerNotice } from "./no-server-notice.tsx";
import { ProblemCard } from "./problem-card.tsx";
import { noServer, NO_SERVER_TITLE, type ResponseProblem } from "./responses.ts";
import { agentServerUp, PROBE_TIMEOUT_MS } from "./server-status.ts";

const HEALTH = { status: "ok", contractVersion: "urn:x:v1 sha256:abc" };
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const html = (status: number) => new Response("<html>Not Found</html>", { status });

const problem = (change: Partial<ResponseProblem>): ResponseProblem => ({
  kind: "http",
  request: "POST /api/prompt",
  httpStatus: 404,
  title: "Not Found",
  details: [],
  excerpt: "",
  ...change,
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("no agent server [R2-NOSERVER]", () => {
  it("is a request nobody answered: no connection, or an HTTP error that is not the server's own", () => {
    expect(noServer(problem({ kind: "network", httpStatus: undefined }))).toBe(true);
    for (const httpStatus of [404, 405, 501, 502])
      expect(noServer(problem({ httpStatus })), String(httpStatus)).toBe(true);
    for (const httpStatus of [500, 503, 504])
      expect(noServer(problem({ httpStatus })), String(httpStatus)).toBe(false);
    expect(noServer(problem({ httpStatus: 503, code: "shutting_down" }))).toBe(false);
    expect(noServer(problem({ kind: "network", httpStatus: 200 }))).toBe(false);
    expect(noServer(problem({ kind: "contract", httpStatus: 200 }))).toBe(false);
  });

  it("probes GET {base}/health: the server's own JSON is a server, everything else is none", async () => {
    const fetch = vi.fn(async (_url: string) => json(200, HEALTH));
    vi.stubGlobal("fetch", fetch);
    expect(await agentServerUp("/x/api")).toBe(true);
    expect(fetch.mock.calls[0]?.[0]).toBe("/x/api/health");
    vi.stubGlobal("fetch", async () => json(503, { ...HEALTH, status: "degraded" }));
    expect(await agentServerUp()).toBe(true);
    vi.stubGlobal("fetch", async () => html(404));
    expect(await agentServerUp()).toBe(false);
    vi.stubGlobal("fetch", async () => new Response("<html>app</html>", { status: 200 }));
    expect(await agentServerUp()).toBe(false);
    vi.stubGlobal("fetch", async () => json(200, { status: "ok" }));
    expect(await agentServerUp()).toBe(false);
    vi.stubGlobal("fetch", async () => Promise.reject(new TypeError("Failed to fetch")));
    expect(await agentServerUp()).toBe(false);
  });

  it("gives up on a probe nobody answers after the timeout", async () => {
    vi.useFakeTimers();
    vi.stubGlobal(
      "fetch",
      (_url: string, { signal }: { signal: AbortSignal }) =>
        new Promise((_resolve, reject) =>
          signal.addEventListener("abort", () => reject(new Error("aborted"))),
        ),
    );
    const answer = agentServerUp();
    await vi.advanceTimersByTimeAsync(PROBE_TIMEOUT_MS + 1);
    expect(await answer).toBe(false);
  });

  it("the notice shows only when the probe finds no server, and «Проверить снова» asks again", async () => {
    let up = false;
    vi.stubGlobal("fetch", async () => (up ? json(200, HEALTH) : html(404)));
    const view = render(<ProbedNoServerNotice />);
    expect(view.container.innerHTML).toBe("");
    const notice = await screen.findByTestId("no-agent-server");
    expect(notice.textContent).toContain(NO_SERVER_TITLE);
    expect(notice.textContent).toContain("/api/");
    up = true;
    await act(async () => userEvent.click(screen.getByRole("button", { name: "Проверить снова" })));
    await vi.waitFor(() => expect(screen.queryByTestId("no-agent-server")).toBeNull());
  });

  it("a turn's problem card says «no agent server» instead of the raw error; other problems stay as they are", () => {
    const { rerender } = render(
      <ProblemCard
        problem={problem({
          kind: "network",
          httpStatus: undefined,
          title: "сервер не ответил",
          details: ["Failed to fetch"],
        })}
      />,
    );
    const card = screen.getByTestId("turn-problem");
    expect(card.getAttribute("data-tone")).toBe("info");
    expect(screen.getByTestId("problem-title").textContent).toBe(NO_SERVER_TITLE);
    expect(card.textContent).not.toContain("Failed to fetch");
    expect(card.textContent).toContain("POST /api/prompt");
    rerender(<ProblemCard problem={problem({ httpStatus: 500, title: "oops" })} />);
    expect(screen.getByTestId("turn-problem").getAttribute("data-tone")).toBe("error");
    expect(screen.getByTestId("problem-title").textContent).toBe("oops");
  });
});
