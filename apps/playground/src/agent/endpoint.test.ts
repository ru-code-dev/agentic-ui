import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { AGENT_API_BASE, agentUrl } from "./endpoint.ts";

afterEach(() => {
  document.head.innerHTML = "";
  history.replaceState(null, "", "/");
});

describe("agent endpoint constant [SV-C12]", () => {
  it("defaults to the server's default base path", () => {
    expect(AGENT_API_BASE).toBe("/api");
    expect(agentUrl("prompt")).toBe("/api/prompt");
  });

  it("is api/ under the folder the page is deployed in [R2-STATIC]", async () => {
    document.head.innerHTML = '<meta name="app-root" content="../">';
    history.replaceState(null, "", "/atomic-a2ui/playground/agent/");
    vi.resetModules();
    const deployed = await import("./endpoint.ts");
    expect(deployed.AGENT_API_BASE).toBe("/atomic-a2ui/playground/api");
    expect(deployed.agentUrl("prompt")).toBe("/atomic-a2ui/playground/api/prompt");
  });

  it("joins a path base or an absolute URL base, with an encoded query", () => {
    expect(agentUrl("progress", { chatId: "a b/ц" }, "/some-path/api/")).toBe(
      "/some-path/api/progress?chatId=a+b%2F%D1%86",
    );
    expect(agentUrl("/models", {}, "https://someserver.com/agent-api")).toBe(
      "https://someserver.com/agent-api/models",
    );
  });
});
