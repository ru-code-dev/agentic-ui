// ATOMIC-FIX4 C, end to end in a real browser: `pnpm dev` follows an edit of atomic's source
// without a manual step. A schema edit (a new optional `probe` prop on Title) reaches the page (props table, JSON Schema
// tab, validator, LLM context, the Agent page's turns), clears the saved chats with a notice, and the
// server's data is synced and the server restarted (its `contractVersion` = the page's). A component-code edit keeps
// the chats and the version. The edited files are restored in a `finally`. It edits the working tree: run it alone
// (`pnpm test:dev-refresh`, a step of `pnpm check` of its own), never beside other suites.
// Run: . scripts/workflow-env.sh && node --test scripts/dev/refresh-smoke.test.mjs
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { test } from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { cleanup, job, scripted } from "./fixtures/test-lib.mjs";
import {
  agentChat,
  browserOn,
  distVersion,
  env,
  eventually,
  restore,
  regenerate,
  sendPrompt,
  serverVersion,
  TITLE_COMPONENT,
  TITLE_SCHEMA,
  WITH_PROBE,
} from "./fixtures/refresh-lib.mjs";

test(
  "[LR-01, LR-02, LR-03, LR-04] dev: a schema edit reaches the page and the server; a component-code edit keeps the chats",
  async () => {
    const originals = new Map(
      [TITLE_SCHEMA, TITLE_COMPONENT].map((f) => [f, readFileSync(f, "utf8")]),
    );
    const run = await scripted();
    const helper = job("pnpm", ["dev", "--config", run.config, "--web-port", String(run.web)], {
      env,
    });
    const origin = `http://127.0.0.1:${run.web}`;
    const api = `http://127.0.0.1:${run.server}`;
    let session;
    try {
      await helper.waitFor(/\(Ctrl\+C stops both\)/);
      const original = distVersion();
      assert.equal(await serverVersion(api), original, "the server starts with atomic's contract");
      session = await browserOn(origin);
      const { page, url } = session;
      const problems = [];
      page.on("pageerror", (error) =>
        problems.push(`${page.url()} ${error.stack || error.message || error}`),
      );

      await agentChat(page, url);
      assert.equal(await page.getByTestId("outdated-chats-notice").count(), 0);

      // 1. A schema edit.
      const edited = originals
        .get(TITLE_SCHEMA)
        .replace(
          "    size: size(),\n",
          '    size: size(),\n    probe: z.string().describe("Live refresh probe.").optional(),\n',
        )
        .replace("import { schema }", 'import { z } from "zod";\nimport { schema }');
      assert.notEqual(edited, originals.get(TITLE_SCHEMA));
      const started = Date.now();
      writeFileSync(TITLE_SCHEMA, edited);
      const changed = await eventually("dist/contract-version.json", () => {
        assert.notEqual(distVersion(), original);
        return distVersion();
      });
      const regenerated = Date.now() - started;
      await eventually("the server's contractVersion", async () =>
        assert.equal(await serverVersion(api), changed),
      );
      const serverAt = Date.now() - started;
      await eventually("the cleared-chats notice", async () => {
        assert.match(
          await page.getByTestId("outdated-chats-notice").innerText(),
          /urn:atomic-a2ui:v1 sha256:.*чаты очищены/s,
        );
      });
      assert.equal(await page.getByTestId("chat-turn").count(), 0, "the old chat is gone");
      const pageAt = Date.now() - started;
      console.log(`schema edit: files ${regenerated} ms, server ${serverAt} ms, page ${pageAt} ms`);

      // The Agent page works against the restarted server (same contract version on both sides).
      await eventually("a turn through the restarted server", async () => {
        await page.goto(url("/agent"));
        if ((await page.getByTestId("chat-turn").count()) === 0) await sendPrompt(page);
        await page
          .getByTestId("turn-status")
          .last()
          .getByText("Интерфейс готов")
          .waitFor({ timeout: 5000 });
      });

      // Props table, JSON Schema tab and validator of the component page.
      await page.goto(url("/components/title/"));
      await page.getByTestId("props-table").getByText("probe", { exact: true }).waitFor();
      await page.getByRole("tab", { name: "JSON Schema", exact: true }).click();
      assert.match(await page.getByTestId("highlighted-code").last().innerText(), /"probe"/);
      await page.getByRole("tab", { name: "JSON", exact: true }).click();
      await page.locator(".cm-content").click();
      await page.keyboard.press("ControlOrMeta+a");
      await page.keyboard.insertText(WITH_PROBE);
      await eventually("the validator takes the new prop", async () => {
        assert.equal((await page.getByTestId("snippet-status").innerText()).trim(), "Valid");
      });
      // The LLM context names it.
      await page.goto(url("/llm-context"));
      await page.getByTestId("final-output").getByRole("button").first().click();
      await eventually("the LLM context", async () => {
        assert.match(await page.getByTestId("final-output").innerText(), /Live refresh probe\./);
      });

      // 2. A component-code edit: same contract, the chats stay.
      await agentChat(page, url);
      const before = distVersion();
      writeFileSync(
        TITLE_COMPONENT,
        `${originals.get(TITLE_COMPONENT)}\nconst liveRefreshProbe = 1;\nvoid liveRefreshProbe;\n`,
      );
      await delay(3000);
      await page.goto(url("/agent"));
      await page.getByTestId("agent-chat").waitFor();
      await eventually("the chat is kept", async () => {
        assert.equal(await page.getByTestId("chat-turn").count(), 1);
      });
      assert.equal(
        await page.getByTestId("outdated-chats-notice").count(),
        0,
        "no notice for a code edit",
      );
      assert.equal(distVersion(), before);
      assert.equal(await serverVersion(api), before);

      // 3. Back to the original sources: the original contract everywhere, again with a notice.
      restore(originals);
      await eventually("the original contract in dist", () =>
        assert.equal(distVersion(), original),
      );
      await eventually("the original contract on the server", async () =>
        assert.equal(await serverVersion(api), original),
      );
      await eventually("the page", async () => {
        await page.goto(url("/components/title/"));
        assert.equal(
          await page.getByTestId("props-table").getByText("probe", { exact: true }).count(),
          0,
        );
      });
      assert.deepEqual(problems, [], helper.output());
      assert.match(
        helper.output(),
        /the contract changed \(urn:atomic-a2ui:v1 sha256:[0-9a-f]{12}\): syncing the server's data/,
      );
      assert.match(helper.output(), /restarting the agent server/);
    } finally {
      restore(originals);
      await session?.browser.close();
      process.kill(-helper.child.pid, "SIGINT");
      await Promise.race([helper.exited, delay(15_000)]);
      cleanup(run, helper);
      regenerate();
    }
  },
  { timeout: 240_000 },
);
