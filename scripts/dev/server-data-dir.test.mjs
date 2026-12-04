import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";

const base = mkdtempSync(join(tmpdir(), "server-data-dir-"));
after(() => rmSync(base, { recursive: true, force: true }));
const SERVER_DATA = fileURLToPath(
  new URL("../../apps/agent-server/scripts/server-data.mjs", import.meta.url),
);

/** `serverData()` of a node process with the given `ATOMIC_A2UI_DIR`, as JSON. */
const dataWith = (dir) =>
  JSON.parse(
    execFileSync(
      process.execPath,
      [
        "-e",
        `import(${JSON.stringify(SERVER_DATA)}).then((m) => console.log(JSON.stringify(m.serverData())))`,
      ],
      { env: { ...process.env, ATOMIC_A2UI_DIR: dir }, encoding: "utf8" },
    ),
  );

test("with ATOMIC_A2UI_DIR the server data comes from that folder's dist, not from the installed package", () => {
  const dist = join(base, "atomic-a2ui", "dist");
  mkdirSync(dist, { recursive: true });
  writeFileSync(join(dist, "catalog.json"), '{"from":"the folder"}');
  writeFileSync(join(dist, "prompt.md"), "PROMPT OF THE FOLDER");
  writeFileSync(join(dist, "contract-version.json"), '{"contractVersion":"v-folder"}');
  const data = dataWith(join(base, "atomic-a2ui"));
  const byName = (name) => data[Object.keys(data).find((key) => key.endsWith(name))];
  assert.equal(byName("catalog.json"), '{"from":"the folder"}');
  assert.equal(byName("contract-version.json"), '{"contractVersion":"v-folder"}');
  assert.match(Object.values(data).join("\n"), /PROMPT OF THE FOLDER/);
});
