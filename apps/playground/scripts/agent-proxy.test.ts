import { describe, expect, it } from "vite-plus/test";
import { agentProxy } from "./agent-proxy.ts";

describe("the dev and preview servers' /api proxy [R2-NOSERVER]", () => {
  it("forwards /api to the agent server's default address, or to the one named", () => {
    expect(agentProxy()).toEqual({
      "/api": { target: "http://127.0.0.1:8787", changeOrigin: false },
    });
    expect(agentProxy("http://127.0.0.1:9000")["/api"]?.target).toBe("http://127.0.0.1:9000");
  });

  it("forwards nothing when the address is empty: there is no agent server", () => {
    expect(agentProxy("")).toEqual({});
  });
});
