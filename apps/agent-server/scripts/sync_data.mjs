/**
 * Writes the generated server data (server-data.mjs) into apps/agent-server/src/agentic_ui_server/data/ (gitignored)
 * and deletes every other file there, so nothing foreign ships in the pyz. A running server never finds a file
 * missing: the folder is not emptied first.
 * Usage: node apps/agent-server/scripts/sync_data.mjs   (root `pnpm run server:sync-data`; part of root `pnpm build`).
 */
import { mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { DATA_DIR, serverData } from "./server-data.mjs";

const pkgDir = fileURLToPath(new URL("..", import.meta.url));
const data = serverData();
const dir = join(pkgDir, DATA_DIR);
const expected = new Set(Object.keys(data).map((path) => relative(DATA_DIR, path)));
mkdirSync(dir, { recursive: true });
for (const name of readdirSync(dir, { recursive: true }))
  if (!expected.has(name) && statSync(join(dir, name)).isFile()) rmSync(join(dir, name));
for (const [path, text] of Object.entries(data)) {
  mkdirSync(dirname(join(pkgDir, path)), { recursive: true });
  writeFileSync(join(pkgDir, path), text);
}
console.log(`agent-server: synced ${Object.keys(data).length} data files into ${DATA_DIR}/`);
