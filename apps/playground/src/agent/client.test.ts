import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { createAgentClient } from "./client.ts";
import { AgentRequestError, bodyProblem, EXCERPT_CHARS, excerptOf } from "./responses.ts";
import { VERSION, versioned } from "./test-fixtures.ts";

const client = () =>
  createAgentClient({ endpoint: "/api", catalogId: "urn:test:v1", contractVersion: VERSION });

const reply = (status: number, body: unknown) =>
  new Response(body === undefined ? "" : typeof body === "string" ? body : JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });

function mockFetch(...responses: Response[]) {
  const fetch = vi.fn<typeof globalThis.fetch>();
  for (const response of responses) fetch.mockResolvedValueOnce(response);
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

const OUTCOME = versioned({
  chatId: "c1",
  status: "ok",
  messages: [],
  text: "",
  fallback: false,
  errors: [],
  attempts: 1,
  durationMs: 3,
});
const failureOf = (call: Promise<unknown>) =>
  call.then(
    () => undefined,
    (error: unknown) => error as AgentRequestError,
  );

afterEach(() => vi.unstubAllGlobals());

describe("agent HTTP client [SV-C12]", () => {
  it("posts prompt and action as JSON with the kit's catalogId to {base}/prompt and {base}/action", async () => {
    const fetch = mockFetch(reply(200, OUTCOME), reply(200, OUTCOME));
    expect(await client().prompt("c1", { text: "Покажи" })).toEqual(OUTCOME);
    await client().action("c1", { surfaceId: "s", event: { name: "go" }, dataModel: { a: 1 } });
    expect(fetch.mock.calls.map(([url, init]) => [url, init?.method, init?.body])).toEqual([
      [
        "/api/prompt",
        "POST",
        JSON.stringify({ chatId: "c1", text: "Покажи", catalogId: "urn:test:v1" }),
      ],
      [
        "/api/action",
        "POST",
        JSON.stringify({
          chatId: "c1",
          surfaceId: "s",
          event: { name: "go" },
          dataModel: { a: 1 },
          catalogId: "urn:test:v1",
        }),
      ],
    ]);
  });

  it("reads a 500 that carries the fallback outcome as an outcome; other errors throw", async () => {
    const fallback = { ...OUTCOME, status: "fallback", fallback: true, reason: "server_error" };
    mockFetch(reply(500, fallback), reply(429, { error: "queue_full", message: "busy" }));
    expect((await client().prompt("c", { text: "x" })).status).toBe("fallback");
    const failure = await failureOf(client().prompt("c", { text: "x" }));
    expect(failure).toBeInstanceOf(AgentRequestError);
    expect(failure).toMatchObject({ status: 429, message: "429 busy" });
    expect(failure?.problem).toMatchObject({
      kind: "http",
      request: "POST /api/prompt",
      httpStatus: 429,
    });
  });

  it("treats the optional progress and models endpoints as absent on 404, asking again with the catalog [SV-C20, SV-C25]", async () => {
    const fetch = mockFetch(reply(404, { error: "not_found" }), reply(404, undefined));
    expect(await client().progress("c 1")).toBeUndefined();
    expect(await client().models("c 1")).toBeUndefined();
    expect(fetch.mock.calls.map(([url]) => url)).toEqual([
      "/api/progress?chatId=c+1&catalogId=urn%3Atest%3Av1",
      "/api/models?chatId=c+1&catalogId=urn%3Atest%3Av1",
    ]);
  });

  it("a 5xx of progress or models is a failure, not an absent endpoint [A3-21]", async () => {
    mockFetch(reply(502, "bad gateway"), reply(503, { error: "x", message: "down" }));
    const api = client();
    for (const [status, call] of [
      [502, api.progress("c")],
      [503, api.models("c")],
    ] as const) {
      const failure = await failureOf(call);
      expect(failure).toBeInstanceOf(AgentRequestError);
      expect(failure?.status).toBe(status);
    }
  });

  it("sends cancel and the chat's model choice", async () => {
    const fetch = mockFetch(
      reply(200, versioned({ chatId: "c", cancelled: true })),
      reply(200, versioned({ chatId: "c", model: "model-b" })),
    );
    expect(await client().cancel("c")).toBe(true);
    expect(await client().setModel("c", "model-b")).toBe("model-b");
    expect(fetch.mock.calls.map(([url, init]) => [url, init?.body])).toEqual([
      ["/api/cancel", JSON.stringify({ chatId: "c", catalogId: "urn:test:v1" })],
      ["/api/model", JSON.stringify({ chatId: "c", model: "model-b", catalogId: "urn:test:v1" })],
    ]);
  });
});

describe("server answers are checked before use [DEC-054, A3-14]", () => {
  it("accepts every endpoint's contract shape", () => {
    expect(bodyProblem("prompt", OUTCOME, VERSION)).toBeUndefined();
    expect(bodyProblem("action", { ...OUTCOME, reason: null }, VERSION)).toBeUndefined();
    const progress = {
      chatId: "c",
      state: "running",
      attempt: 1,
      maxAttempts: 4,
      errors: [],
      errorCount: 0,
      elapsedMs: 5,
    };
    expect(bodyProblem("progress", versioned(progress), VERSION)).toBeUndefined();
    expect(
      bodyProblem("models", versioned({ models: [{ id: "a", name: "A" }], default: "a" }), VERSION),
    ).toBeUndefined();
    expect(bodyProblem("model", versioned({ chatId: "c", model: "" }), VERSION)).toBeUndefined();
    expect(
      bodyProblem("cancel", versioned({ chatId: "c", cancelled: false }), VERSION),
    ).toBeUndefined();
  });

  it("names what is wrong: unknown status, missing errors, messages null, bad progress/models/model/cancel", () => {
    expect(bodyProblem("prompt", { ...OUTCOME, status: "partial" }, VERSION)?.details).toEqual([
      '"status" must be "ok", "fallback" or "cancelled", got "partial"',
    ]);
    expect(bodyProblem("prompt", { ...OUTCOME, errors: undefined }, VERSION)?.details).toEqual([
      '"errors" is missing (expected an array of strings)',
    ]);
    expect(bodyProblem("action", { ...OUTCOME, messages: null }, VERSION)?.details).toEqual([
      '"messages" must be an array, got null',
    ]);
    expect(bodyProblem("progress", versioned({ state: "running" }), VERSION)?.kind).toBe("shape");
    expect(
      bodyProblem("models", versioned({ models: [{ id: 1 }] }), VERSION)?.details,
    ).toHaveLength(1);
    expect(bodyProblem("model", versioned({ chatId: "c" }), VERSION)?.details).toEqual([
      '"model" is missing (expected a string)',
    ]);
    expect(bodyProblem("cancel", versioned({ chatId: "c", cancelled: "yes" }), VERSION)?.kind).toBe(
      "shape",
    );
    expect(bodyProblem("prompt", versioned([]) as unknown, VERSION)?.kind).toBe("shape");
  });

  it("a missing or different contract version is refused with both values, case and spaces included [DEC-056, A4-18]", () => {
    const { contractVersion: _drop, ...bare } = OUTCOME;
    expect(bodyProblem("prompt", bare, VERSION)).toEqual({
      kind: "contract",
      title: `Версия контракта сервера не указана ≠ версии страницы ${VERSION} — обновите одну из сторон`,
      details: [],
    });
    for (const version of ["urn:x sha256:000000000000", ` ${VERSION} `, VERSION.toUpperCase()])
      expect(
        bodyProblem("models", { ...OUTCOME, contractVersion: version }, VERSION),
      ).toMatchObject({
        kind: "contract",
        title: `Версия контракта сервера ${version} ≠ версии страницы ${VERSION} — обновите одну из сторон`,
      });
  });

  it("keeps a truncated excerpt of the raw body", () => {
    const long = "x".repeat(EXCERPT_CHARS + 50);
    expect(excerptOf(long)).toBe(`${"x".repeat(EXCERPT_CHARS)}… (${long.length} символов)`);
    expect(excerptOf("short")).toBe("short");
  });

  it("a 500 JSON that is not a fallback outcome keeps the server's message (A3-14d)", async () => {
    mockFetch(reply(500, { status: "error", message: "database unavailable" }));
    const failure = await failureOf(client().prompt("c", { text: "x" }));
    expect(failure?.problem).toMatchObject({
      kind: "http",
      httpStatus: 500,
      title: "database unavailable",
      request: "POST /api/prompt",
    });
    expect(failure?.problem.excerpt).toContain("database unavailable");
  });

  it("a 200 that is not JSON, and a malformed 200, carry request, status and excerpt", async () => {
    mockFetch(reply(200, "<html>proxy</html>"));
    expect((await failureOf(client().prompt("c", { text: "x" })))?.problem).toMatchObject({
      kind: "shape",
      httpStatus: 200,
      excerpt: "<html>proxy</html>",
    });
    mockFetch(reply(200, { ...OUTCOME, messages: null }));
    const failure = await failureOf(
      client().action("c", { surfaceId: "s", event: { name: "go" } }),
    );
    expect(failure?.problem).toMatchObject({ kind: "shape", request: "POST /api/action" });
    expect(failure?.message).not.toContain("network");
  });

  it("no answer is `network`; an answer the page aborted is `timeout`", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Promise.reject(new TypeError("Failed to fetch"))),
    );
    expect((await failureOf(client().prompt("c", { text: "x" })))?.problem.kind).toBe("network");
    const abort = new AbortController();
    abort.abort("stop");
    expect((await failureOf(client().prompt("c", { text: "x" }, abort.signal)))?.problem.kind).toBe(
      "timeout",
    );
  });
});
